import React, { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { readStored, writeStored } from '@/utils/browserStorage';
import {
  Action, CARD_HEIGHT, CARD_WIDTH, Destination, Stack, Table, counterPosition, findPile, historyReducer, parseTable,
  startHistory, topCard, visibleSide,
} from '@/play/table';
import { isLandscapeType } from '@/utils/cardImage';
import { NEWEST_PACK } from '@/utils/cardCatalog';
import ActionMenu, { COUNTERS, MARKERS, MenuTarget, ownerLabel } from './ActionMenu';
import AddCards from './AddCards';
import CardView from './CardView';
import HandTray from './HandTray';
import PileDialog from './PileDialog';
import styles from './PlayArea.module.css';

const TABLE_KEY = 'octobot-play-table';
const SAVE_DELAY_MS = 400;
const DRAG_THRESHOLD = 5;
const LONG_PRESS_MS = 500;
const ZOOM = { min: 0.2, max: 2 };
const NUDGE = 20;

/** `x` and `y` are where the table's origin sits inside the surface, in pixels. */
interface View { x: number; y: number; zoom: number }
interface Point { x: number; y: number }

type Drag = { start: Point; now: Point } & (
  | { kind: 'stacks'; ids: string[]; joined: boolean }
  | { kind: 'counter'; id: string }
  | { kind: 'hand'; cardId: string }
  | { kind: 'pan'; from: View }
  | { kind: 'box' }
);

const loadTable = (): { table: Table | null; unreadable: boolean } => {
  const stored = readStored(TABLE_KEY);
  const table = parseTable(stored);
  return { table, unreadable: stored !== null && table === null };
};

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const topFirst = (stack: Stack) => [...stack.cards].reverse().map(card => card.id);
const clampZoom = (zoom: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, zoom));
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('input, textarea, select, dialog, [role="dialog"]') !== null;

const describeStack = (table: Table, stack: Stack): string => {
  const side = visibleSide(table, topCard(stack));
  const name = side ? side.name : 'Face-down card';
  const size = `${stack.cards.length} ${stack.cards.length === 1 ? 'card' : 'cards'}`;
  // Starts with the words on the pile's badge, so speaking what is visible finds it.
  if (stack.role) return `${ownerLabel(stack.role.owner)} ${stack.role.kind} ${size}, ${name}`;
  return stack.cards.length > 1 ? `${name}, ${size}` : name;
};

/** Loaded only in the browser, so the saved table can be read before the first render. */
const PlayArea: React.FC<{ initialLink: string | null }> = ({ initialLink }) => {
  const [saved] = useState(loadTable);
  const [history, dispatch] = useReducer(historyReducer, undefined, () => startHistory(saved.table ?? undefined));
  const table = history.present;

  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 0.8 });
  const [selected, setSelected] = useState<string[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [looking, setLooking] = useState<{ stackId: string; cardIds: string[] } | null>(null);
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [canSave, setCanSave] = useState(true);
  const [fitRequest, setFitRequest] = useState(0);

  const surface = useRef<HTMLDivElement>(null);
  /** What the pointer is over, for keyboard shortcuts. Never rendered. */
  const hovered = useRef<{ stackId?: string; cardId?: string }>({});
  /** The press in progress, before it has moved far enough to be a drag. */
  const press = useRef<{ start: Point; begin: () => Drag; timer?: number } | null>(null);
  const suppressClick = useRef(false);

  const act = useCallback((action: Action, sameStep = false) => dispatch({ type: 'do', action, sameStep }), []);
  const present = new Set(table.stacks.map(({ id }) => id));
  const selection = selected.filter(id => present.has(id));

  /* ---------- Saving ---------- */

  useEffect(() => {
    const save = () => setCanSave(writeStored(TABLE_KEY, table));
    const timer = window.setTimeout(save, SAVE_DELAY_MS);
    // Closing the tab must not lose the last few moves.
    const flush = () => { writeStored(TABLE_KEY, table); };
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flush);
    };
  }, [table]);

  // Leaving for another page of this site does not fire `pagehide`.
  const latest = useRef(table);
  // A layout effect, so fitting the view below already sees cards that were just added.
  useLayoutEffect(() => { latest.current = table; }, [table]);
  useEffect(() => () => { writeStored(TABLE_KEY, latest.current); }, []);

  /* ---------- View ---------- */

  const toTable = (point: Point): Point => {
    const bounds = surface.current?.getBoundingClientRect();
    return { x: (point.x - (bounds?.left ?? 0) - view.x) / view.zoom, y: (point.y - (bounds?.top ?? 0) - view.y) / view.zoom };
  };

  const zoomAt = useCallback((factor: number, at?: Point) => {
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds) return;
    const point = at ? { x: at.x - bounds.left, y: at.y - bounds.top } : { x: bounds.width / 2, y: bounds.height / 2 };
    setView(current => {
      const zoom = clampZoom(current.zoom * factor);
      const scale = zoom / current.zoom;
      return { zoom, x: point.x - (point.x - current.x) * scale, y: point.y - (point.y - current.y) * scale };
    });
  }, []);

  // Fits on arrival, after each import, and when asked.
  useLayoutEffect(() => {
    const element = surface.current;
    if (!element) return;
    const { clientWidth, clientHeight } = element;
    const { stacks } = latest.current;
    if (stacks.length === 0) {
      setView({ x: clientWidth / 2, y: clientHeight / 2, zoom: 0.8 });
      return;
    }
    const margin = CARD_HEIGHT * 0.65;
    const left = Math.min(...stacks.map(({ x }) => x)) - margin;
    const right = Math.max(...stacks.map(({ x }) => x)) + margin;
    const top = Math.min(...stacks.map(({ y }) => y)) - margin;
    const bottom = Math.max(...stacks.map(({ y }) => y)) + margin;
    const zoom = Math.min(1.1, clampZoom(Math.min(clientWidth / (right - left), clientHeight / (bottom - top))));
    setView({ zoom, x: clientWidth / 2 - ((left + right) / 2) * zoom, y: clientHeight / 2 - ((top + bottom) / 2) * zoom });
  }, [fitRequest]);

  // React attaches wheel listeners passively, which cannot stop the page scrolling.
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(Math.exp(-event.deltaY * 0.0015), { x: event.clientX, y: event.clientY });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  /* ---------- Pointer ---------- */

  const openStackMenu = (stackId: string, point: Point) => {
    const ids = selection.includes(stackId) ? selection : [stackId];
    setSelected(ids);
    setMenu({ kind: 'stacks', ids, ...point });
  };

  const cancelPress = () => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary || !(event.target instanceof Element)) return;
    const { target } = event;
    const handCard = target.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard;
    const start = { x: event.clientX, y: event.clientY };
    suppressClick.current = false;

    if (handCard) {
      press.current = { start, begin: () => ({ kind: 'hand', cardId: handCard, start, now: start }) };
      return;
    }
    if (!surface.current?.contains(target) || target.closest('[data-control]')) return;

    const counterId = target.closest<HTMLElement>('[data-counter]')?.dataset.counter;
    const stackId = target.closest<HTMLElement>('[data-stack]')?.dataset.stack;
    if (counterId) {
      press.current = { start, begin: () => ({ kind: 'counter', id: counterId, start, now: start }) };
    } else if (stackId) {
      const takeTop = event.shiftKey && (table.stacks.find(({ id }) => id === stackId)?.cards.length ?? 0) > 1;
      press.current = {
        start,
        begin: () => {
          if (takeTop) {
            // The reducer names the new stack from this counter.
            const id = `s${table.nextId}`;
            act({ type: 'takeTop', stackId });
            setSelected([id]);
            return { kind: 'stacks', ids: [id], joined: true, start, now: start };
          }
          const ids = selection.includes(stackId) ? selection : [stackId];
          setSelected(ids);
          return { kind: 'stacks', ids, joined: false, start, now: start };
        },
        timer: event.pointerType === 'touch' ? window.setTimeout(() => {
          press.current = null;
          suppressClick.current = true;
          openStackMenu(stackId, start);
        }, LONG_PRESS_MS) : undefined,
      };
    } else {
      const boxing = event.shiftKey;
      press.current = { start, begin: () => (boxing ? { kind: 'box', start, now: start } : { kind: 'pan', from: view, start, now: start }) };
    }
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const now = { x: event.clientX, y: event.clientY };
    if (press.current) {
      const { start, begin } = press.current;
      if (Math.hypot(now.x - start.x, now.y - start.y) < DRAG_THRESHOLD) return;
      cancelPress();
      // Capture only once dragging, so plain clicks still reach buttons.
      event.currentTarget.setPointerCapture(event.pointerId);
      suppressClick.current = true;
      setDrag({ ...begin(), now });
      return;
    }
    if (drag) {
      setDrag({ ...drag, now });
      if (drag.kind === 'pan') setView({ ...drag.from, x: drag.from.x + now.x - drag.start.x, y: drag.from.y + now.y - drag.start.y });
      return;
    }
    if (event.target instanceof Element) {
      hovered.current = {
        stackId: event.target.closest<HTMLElement>('[data-stack]')?.dataset.stack,
        cardId: event.target.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard,
      };
    }
  };

  /** A hand under the pointer, and the place in it when hovering one of its cards. */
  const handAt = (point: Point): Extract<Destination, { kind: 'hand' }> | null => {
    const element = document.elementFromPoint(point.x, point.y);
    const tab = element?.closest<HTMLElement>('[data-hand-tab]')?.dataset.handTab;
    if (tab !== undefined) return { kind: 'hand', hand: Number(tab) };
    if (!element?.closest('[data-hand-drop]')) return null;
    const cardId = element.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard;
    const index = table.hands[table.activeHand].findIndex(card => card.id === cardId);
    return { kind: 'hand', hand: table.activeHand, ...(index >= 0 ? { index } : {}) };
  };

  const onPointerUp = (event: React.PointerEvent) => {
    cancelPress();
    if (!drag) return;
    setDrag(null);
    const now = { x: event.clientX, y: event.clientY };
    const dx = (now.x - drag.start.x) / view.zoom;
    const dy = (now.y - drag.start.y) / view.zoom;

    switch (drag.kind) {
      case 'pan':
        return;
      case 'box': {
        const a = toTable(drag.start);
        const b = toTable(now);
        setSelected(table.stacks.filter(({ x, y }) =>
          x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x) && y >= Math.min(a.y, b.y) && y <= Math.max(a.y, b.y)).map(({ id }) => id));
        return;
      }
      case 'counter': {
        const counter = table.counters.find(({ id }) => id === drag.id);
        if (!counter) return;
        const from = counterPosition(table, counter);
        act({ type: 'moveCounter', counterId: drag.id, x: from.x + dx, y: from.y + dy });
        return;
      }
      case 'stacks': {
        const hand = handAt(now);
        if (hand) {
          const cardIds = table.stacks.filter(({ id }) => drag.ids.includes(id)).flatMap(topFirst);
          act({ type: 'moveCards', cardIds, to: hand }, drag.joined);
        } else {
          act({ type: 'drop', stackIds: drag.ids, dx, dy }, drag.joined);
        }
        return;
      }
      case 'hand': {
        const hand = handAt(now);
        if (hand) {
          act({ type: 'moveCards', cardIds: [drag.cardId], to: hand });
          return;
        }
        // Landing it, then dropping it in place, joins a stack if it lands on one.
        const id = `s${table.nextId}`;
        act({ type: 'moveCards', cardIds: [drag.cardId], to: { kind: 'table', ...toTable(now), faceUp: true } });
        act({ type: 'drop', stackIds: [id], dx: 0, dy: 0 }, true);
      }
    }
  };

  const onClickCapture = (event: React.MouseEvent) => {
    if (!suppressClick.current) return;
    // The click that ends a drag is not a click.
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const onSurfaceClick = (event: React.MouseEvent) => {
    if (!(event.target instanceof Element) || event.target.closest('[data-control], [data-counter]')) return;
    const stackId = event.target.closest<HTMLElement>('[data-stack]')?.dataset.stack;
    if (!stackId) setSelected([]);
    else if (event.shiftKey || event.ctrlKey || event.metaKey) {
      setSelected(selection.includes(stackId) ? selection.filter(id => id !== stackId) : [...selection, stackId]);
    } else setSelected([stackId]);
  };

  const onContextMenu = (event: React.MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const stackId = event.target.closest<HTMLElement>('[data-stack]')?.dataset.stack;
    const cardId = event.target.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard;
    if (!stackId && !cardId) return;
    event.preventDefault();
    cancelPress();
    // A keyboard-opened menu reports no useful pointer position.
    const bounds = event.target.getBoundingClientRect();
    const point = event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: bounds.left, y: bounds.top };
    if (cardId) setMenu({ kind: 'hand', cardId, ...point });
    else if (stackId) openStackMenu(stackId, point);
  };

  /* ---------- Keyboard ---------- */

  const drawFrom = (stackId: string | undefined, count: number) => {
    const stack = (stackId && table.stacks.find(({ id }) => id === stackId)) || findPile(table, table.activeHand, 'deck');
    if (stack) act({ type: 'moveCards', cardIds: topFirst(stack).slice(0, count), to: { kind: 'hand', hand: table.activeHand } });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (isTyping(event.target) || drag) return;
    const focused = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-stack]')?.dataset.stack : undefined;
    const over = hovered.current.stackId && present.has(hovered.current.stackId) ? hovered.current.stackId : undefined;
    const pointed = focused ?? over;
    const targets = pointed && !selection.includes(pointed) ? [pointed] : selection;
    const key = event.key.toLowerCase();
    const handled = () => event.preventDefault();

    if (event.ctrlKey || event.metaKey) {
      if (key === 'z') { handled(); dispatch({ type: event.shiftKey ? 'redo' : 'undo' }); }
      if (key === 'y') { handled(); dispatch({ type: 'redo' }); }
      return;
    }
    if (event.key === 'Alt') {
      handled();
      const stack = table.stacks.find(({ id }) => id === pointed);
      setEnlarged(hovered.current.cardId ?? (stack ? topCard(stack).id : null));
      return;
    }
    if (event.altKey) return;

    const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
    if (digit) {
      if (event.shiftKey) dispatch({ type: 'switchHand', hand: Number(digit) - 1 });
      else if (!event.repeat) drawFrom(pointed ?? (selection.length === 1 ? selection[0] : undefined), Number(digit));
      handled();
      return;
    }
    if (key === 'escape') {
      setSelected([]);
      setEnlarged(null);
      return;
    }
    if (targets.length === 0) return;

    const arrows: Record<string, Point> = {
      arrowleft: { x: -NUDGE, y: 0 }, arrowright: { x: NUDGE, y: 0 }, arrowup: { x: 0, y: -NUDGE }, arrowdown: { x: 0, y: NUDGE },
    };
    if (key === 'f') act({ type: 'flip', stackIds: targets });
    else if (key === 'q') act({ type: 'rotate', stackIds: targets, by: -90 });
    else if (key === 'e') act({ type: 'rotate', stackIds: targets, by: 90 });
    else if (key === 'r' && targets.length === 1) act({ type: 'shuffle', stackId: targets[0], seed: randomSeed() });
    else if (arrows[key]) act({ type: 'drop', stackIds: targets, dx: arrows[key].x, dy: arrows[key].y });
    else if (key === 'enter' && focused) {
      const bounds = (event.target as Element).getBoundingClientRect();
      openStackMenu(focused, { x: bounds.left, y: bounds.top });
    } else return;
    handled();
  };

  const keyHandler = useRef(onKeyDown);
  useEffect(() => { keyHandler.current = onKeyDown; });
  useEffect(() => {
    const down = (event: KeyboardEvent) => keyHandler.current(event);
    const release = () => setEnlarged(null);
    const up = (event: KeyboardEvent) => { if (event.key === 'Alt') release(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
    };
  }, []);

  /* ---------- Drawing ---------- */

  const offset = drag && { x: (drag.now.x - drag.start.x) / view.zoom, y: (drag.now.y - drag.start.y) / view.zoom };
  const isDragged = (stackId: string | undefined) => drag?.kind === 'stacks' && stackId !== undefined && drag.ids.includes(stackId);
  // Drawn in a fixed order and layered by z-index: moving DOM nodes would drop keyboard focus.
  const layers = new Map(table.stacks.map((stack, layer) => [stack.id, layer + 1]));
  const inDomOrder = [...table.stacks].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const everyCard = [...table.stacks.flatMap(stack => stack.cards), ...table.hands.flat()];
  const enlargedCard = enlarged ? everyCard.find(card => card.id === enlarged) : undefined;
  const enlargedSide = enlargedCard ? visibleSide(table, enlargedCard) : null;
  const draggedHandCard = drag?.kind === 'hand' ? everyCard.find(card => card.id === drag.cardId) : undefined;
  const bounds = drag?.kind === 'box' ? {
    left: Math.min(drag.start.x, drag.now.x), top: Math.min(drag.start.y, drag.now.y),
    width: Math.abs(drag.now.x - drag.start.x), height: Math.abs(drag.now.y - drag.start.y),
  } : null;

  const addLooseCounter = (label: string) => {
    const isMarker = (MARKERS as readonly string[]).includes(label);
    const element = surface.current;
    const center = { x: ((element?.clientWidth ?? 0) / 2 - view.x) / view.zoom, y: ((element?.clientHeight ?? 0) / 2 - view.y) / view.zoom };
    act({ type: 'addCounter', label, value: isMarker ? null : label === 'Health' ? 10 : 0, ...center });
  };

  return (
    <div
      className={styles.play}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { cancelPress(); setDrag(null); }}
      onClickCapture={onClickCapture}
      onContextMenu={onContextMenu}
    >
      <div className={styles.top}>
        <AddCards
          initialLink={initialLink}
          onImport={payload => { act({ type: 'import', payload, x: 0, y: 0 }); setFitRequest(count => count + 1); }}
        />
        <div className={styles.tools} role="toolbar" aria-label="Table">
          <button type="button" disabled={history.past.length === 0} onClick={() => dispatch({ type: 'undo' })}>Undo</button>
          <button type="button" disabled={history.future.length === 0} onClick={() => dispatch({ type: 'redo' })}>Redo</button>
          <button type="button" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.25)}>−</button>
          <button type="button" aria-label="Zoom in" onClick={() => zoomAt(1.25)}>+</button>
          <button type="button" onClick={() => setFitRequest(count => count + 1)}>Show all</button>
          <select aria-label="Add a counter" value="" onChange={event => addLooseCounter(event.target.value)}>
            <option value="" disabled>Counter…</option>
            {[...COUNTERS, ...MARKERS].map(name => <option key={name}>{name}</option>)}
          </select>
          <button
            type="button"
            disabled={selection.length === 0}
            onClick={event => {
              const { left, bottom } = event.currentTarget.getBoundingClientRect();
              setMenu({ kind: 'stacks', ids: selection, x: left, y: bottom });
            }}
          >Actions{selection.length > 1 && ` (${selection.length})`}</button>
          <button type="button" disabled={table.stacks.length === 0 && everyCard.length === 0} onClick={() => act({ type: 'clear' })}>Clear table</button>
        </div>
        <details className={styles.help}>
          <summary>Controls</summary>
          <ul>
            <li>Drag a card or pile to move it. Drop it on the middle of another to stack them.</li>
            <li>Shift and drag a pile to take its top card. Shift and drag the table to select several.</li>
            <li>Right-click, long-press, or press Enter for every action.</li>
            <li>F flips. Q and E turn. R shuffles. 1 to 9 draws. Arrows move. Hold Alt to enlarge.</li>
            <li>Shift+1 to Shift+5 switches hands. Ctrl+Z undoes.</li>
          </ul>
          <p>Decklists know cards through {NEWEST_PACK}.</p>
        </details>
      </div>
      {saved.unreadable && <p role="status" className={styles.problem}>Your saved table could not be read, so this one starts empty.</p>}
      {!canSave && <p role="status" className={styles.problem}>This browser is not saving the table. It will be lost when you leave.</p>}

      <div
        ref={surface}
        data-surface
        className={styles.surface}
        data-panning={drag?.kind === 'pan' || undefined}
        role="region"
        aria-label="Table"
        onClick={onSurfaceClick}
      >
        {table.stacks.length === 0 && (
          <p className={styles.emptyTable}>The table is empty. Paste a page link or a decklist above to add cards.</p>
        )}
        <div className={styles.world} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
          {inDomOrder.map(stack => {
            const side = visibleSide(table, topCard(stack));
            const sideways = side !== null && isLandscapeType(side.type);
            const width = sideways ? CARD_HEIGHT : CARD_WIDTH;
            const height = sideways ? CARD_WIDTH : CARD_HEIGHT;
            const dragged = isDragged(stack.id);
            const x = stack.x + (dragged && offset ? offset.x : 0) - width / 2;
            const y = stack.y + (dragged && offset ? offset.y : 0) - height / 2;
            return (
              <div
                key={stack.id}
                className={styles.stack}
                role="button"
                tabIndex={0}
                aria-haspopup="dialog"
                aria-label={describeStack(table, stack)}
                aria-pressed={selection.includes(stack.id)}
                data-stack={stack.id}
                data-pile={stack.cards.length > 1 || undefined}
                data-dragged={dragged || undefined}
                style={{
                  width, height, transform: `translate(${x}px, ${y}px) rotate(${stack.rotation}deg)`,
                  zIndex: dragged ? layers.size + 1 : layers.get(stack.id),
                }}
              >
                <CardView side={side} />
                {(stack.cards.length > 1 || stack.role) && (
                  <span className={styles.count} style={{ transform: `rotate(${-stack.rotation}deg)` }}>
                    {stack.role && `${ownerLabel(stack.role.owner)} ${stack.role.kind} `}{stack.cards.length}
                  </span>
                )}
              </div>
            );
          })}
          {table.counters.map(counter => {
            const position = counterPosition(table, counter);
            const moves = offset && ((drag?.kind === 'counter' && drag.id === counter.id) || isDragged(counter.stackId));
            return (
              <div
                key={counter.id}
                className={styles.counter}
                role="group"
                aria-label={counter.value === null ? counter.label : `${counter.label}: ${counter.value}`}
                data-counter={counter.id}
                data-kind={counter.label.toLowerCase()}
                data-dragged={moves || undefined}
                style={{ zIndex: layers.size + 2, transform: `translate(${position.x + (moves ? offset.x : 0)}px, ${position.y + (moves ? offset.y : 0)}px) translate(-50%, -50%)` }}
              >
                {counter.value !== null && (
                  <button type="button" data-control="" aria-label={`Lower ${counter.label}`} onClick={() => act({ type: 'changeCounter', counterId: counter.id, by: -1 })}>−</button>
                )}
                <span>{counter.label}{counter.value !== null && <strong> {counter.value}</strong>}</span>
                {counter.value !== null && (
                  <button type="button" data-control="" aria-label={`Raise ${counter.label}`} onClick={() => act({ type: 'changeCounter', counterId: counter.id, by: 1 })}>+</button>
                )}
                <button type="button" data-control="" aria-label={`Remove ${counter.label}`} onClick={() => act({ type: 'removeCounter', counterId: counter.id })}>×</button>
              </div>
            );
          })}
        </div>
      </div>

      <HandTray
        table={table}
        draggedCardId={drag?.kind === 'hand' ? drag.cardId : null}
        onAction={act}
        onSwitch={hand => dispatch({ type: 'switchHand', hand })}
        onOpenCard={(cardId, element) => {
          const { left, top } = element.getBoundingClientRect();
          setMenu({ kind: 'hand', cardId, x: left, y: top });
        }}
        onDraw={() => drawFrom(undefined, 1)}
        seed={randomSeed}
      />

      {bounds && <div className={styles.box} style={bounds} />}
      {drag && draggedHandCard && (
        <div className={styles.ghost} style={{ left: drag.now.x, top: drag.now.y, width: CARD_WIDTH * view.zoom }}>
          <CardView side={table.faces[draggedHandCard.code].front} />
        </div>
      )}
      {menu && (
        <ActionMenu
          table={table}
          target={menu}
          onAction={act}
          onEnlarge={setEnlarged}
          onLook={(stackId, count) => {
            const stack = table.stacks.find(({ id }) => id === stackId);
            if (stack) setLooking({ stackId, cardIds: count === 'all' ? topFirst(stack) : topFirst(stack).slice(0, count) });
          }}
          onClose={() => setMenu(null)}
          seed={randomSeed}
        />
      )}
      {looking && (
        <PileDialog table={table} {...looking} onAction={act} onClose={() => setLooking(null)} seed={randomSeed} />
      )}
      {enlargedSide && (
        <button type="button" className={styles.enlarged} aria-label={`${enlargedSide.name}, enlarged. Close`} onClick={() => setEnlarged(null)}>
          <CardView side={enlargedSide} />
        </button>
      )}
    </div>
  );
};

export default PlayArea;
