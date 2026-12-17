import React, { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { readStored, writeStored } from '@/utils/browserStorage';
import {
  ACCELERATION, Action, CARD_HEIGHT, CARD_WIDTH, COUNTER_TYPES, Counter, Destination, FIRST_PLAYER, HEALTH, Rotation, STACK_DISTANCE, STATUS_CARDS, Stack, Table, cardBack,
  counterKind, counterPosition,
  halfSize, historyReducer, isArtTurned, openCounterSpot, parseTable, shuffledPile, stackSize, startHistory, startingValue, topCard, turned, visibleSide,
} from '@/play/table';
import { NEWEST_PACK } from '@/utils/cardCatalog';
import ActionMenu, { MenuTarget, ownerLabel } from './ActionMenu';
import AddCards from './AddCards';
import CardView from './CardView';
import CounterToken from './CounterToken';
import HandTray from './HandTray';
import PileDialog from './PileDialog';
import { useFullScreen } from './useFullScreen';
import sharedStyles from '@/styles/Shared.module.css';
import styles from './PlayArea.module.css';

const TABLE_KEY = 'octobot-play-table';
const SAVE_DELAY_MS = 400;
/** How far a press may stray before it is a drag. A finger never holds quite still. */
const DRAG_THRESHOLD = { mouse: 5, touch: 10 };
const LONG_PRESS_MS = 500;
/** Holding a pile this long picks up all of it; dragging sooner takes its top card. */
const LIFT_MS = 1000;
/** The riffle: each card's flight, and how far apart they set off. */
const RIFFLE = { cards: 6, flight: 480, stagger: 45 };
const RIFFLE_MS = RIFFLE.flight + RIFFLE.stagger * (RIFFLE.cards - 1);
/** How long the still label stays, where motion is unwelcome. */
const SHUFFLED_LABEL_MS = 1500;
const ZOOM = { min: 0.2, max: 2 };
const NUDGE = 20;

/** `x` and `y` are where the table's origin sits inside the surface, in pixels. */
interface View { x: number; y: number; zoom: number }
interface Point { x: number; y: number }

type Drag = { start: Point; now: Point } & (
  /**
   * `taken` means the drag began by taking a card off a pile. That, and every
   * flip and turn on the way, is one undo step with the drop.
   */
  | { kind: 'stacks'; ids: string[]; taken: boolean; flipped?: boolean; turned?: boolean }
  | { kind: 'counter'; id: string }
  | { kind: 'newCounter'; label: string }
  | { kind: 'hand'; cardId: string; faceUp: boolean; rotation: Rotation }
  | { kind: 'pan'; from: View }
  | { kind: 'box' }
);

interface Shuffle { stackId: string; run: number; still: boolean; times: number }

const loadTable = (): { table: Table | null; unreadable: boolean } => {
  const stored = readStored(TABLE_KEY);
  const table = parseTable(stored);
  return { table, unreadable: stored !== null && table === null };
};

/** Whether a drag has already changed the table before its drop. */
const hasChanged = (drag: Extract<Drag, { kind: 'stacks' }>): boolean => drag.taken || Boolean(drag.flipped || drag.turned);

/** How long after one digit the next still belongs to the same number. */
const TYPING_MS = 1500;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const topFirst = (stack: Stack) => [...stack.cards].reverse().map(card => card.id);
const clampZoom = (zoom: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, zoom));
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('input, textarea, select, dialog, [role="dialog"]') !== null;

const describeStack = (table: Table, stack: Stack): string => {
  const side = visibleSide(table, topCard(stack));
  const name = side ? `${side.name}${topCard(stack).open ? ', opened' : ''}` : `Face-down ${cardBack(table, topCard(stack))} card`;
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
  const [looking, setLooking] = useState<{ stackId: string | null; center: Point; cardIds: string[] } | null>(null);
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [canSave, setCanSave] = useState(true);
  const [fitRequest, setFitRequest] = useState(0);

  const root = useRef<HTMLDivElement>(null);
  const fullScreen = useFullScreen(root);
  const surface = useRef<HTMLDivElement>(null);
  /** What the pointer is over, for keyboard shortcuts. Never rendered. */
  const hovered = useRef<{ stackId?: string; cardId?: string; counterId?: string }>({});
  /** The press in progress, before it has moved far enough to be a drag. `card` is set when it holds cards, so keys can act on them. */
  const press = useRef<{ start: Point; begin: () => Drag; card?: boolean; timer?: number; pile?: { id: string; since: number; lifted: boolean } } | null>(null);
  /** The number being typed on a health tracker, so a second digit joins the first. */
  const typed = useRef({ counterId: '', text: '', at: 0 });
  /** The pile held long enough to move whole, shown before it moves. */
  const [lifted, setLifted] = useState<string | null>(null);
  const suppressClick = useRef(false);
  /** Set when a held finger has done its work, as the browser may report the same hold as a right-click. */
  const heldPress = useRef(false);
  /** Whether the view is still the automatic one, so a resized table can fit its cards again. */
  const fitted = useRef(true);

  /** Piles showing that they were just shuffled. Only a picture: never saved, and not part of undo. */
  const [shuffles, setShuffles] = useState<Shuffle[]>([]);
  /** Numbers each shuffle, so every one is drawn and announced anew. */
  const runs = useRef(0);
  const [lastRun, setLastRun] = useState(0);
  const latest = useRef(table);

  const showShuffle = useCallback((stackId: string) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const run = (runs.current += 1);
    setLastRun(run);
    setShuffles(current => [
      ...current.filter(other => other.stackId !== stackId),
      { stackId, run, still, times: (current.find(other => other.stackId === stackId)?.times ?? 0) + 1 },
    ]);
    window.setTimeout(() => setShuffles(current => current.filter(other => other.run !== run)), still ? SHUFFLED_LABEL_MS : RIFFLE_MS);
  }, []);

  const act = useCallback((action: Action, sameStep = false) => {
    const shuffled = shuffledPile(latest.current, action);
    if (shuffled) showShuffle(shuffled);
    dispatch({ type: 'do', action, sameStep });
  }, [showShuffle]);
  /** A shuffle still playing would look like the undo or redo shuffled. */
  const step = (type: 'undo' | 'redo') => {
    setShuffles([]);
    dispatch({ type });
  };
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
    fitted.current = false;
    const point = at ? { x: at.x - bounds.left, y: at.y - bounds.top } : { x: bounds.width / 2, y: bounds.height / 2 };
    setView(current => {
      const zoom = clampZoom(current.zoom * factor);
      const scale = zoom / current.zoom;
      return { zoom, x: point.x - (point.x - current.x) * scale, y: point.y - (point.y - current.y) * scale };
    });
  }, []);

  const fitView = useCallback(() => {
    const element = surface.current;
    if (!element) return;
    const { clientWidth, clientHeight } = element;
    fitted.current = true;
    const { stacks, counters } = latest.current;
    if (stacks.length === 0) {
      setView({ x: clientWidth / 2, y: clientHeight / 2, zoom: 0.8 });
      return;
    }
    const margin = CARD_HEIGHT * 0.65;
    // Counters too: status cards hang below their card, and any counter can lie on its own.
    const points = [
      ...stacks.map(stack => {
        // An opened card reaches past the margin that suits every other card.
        const half = halfSize(latest.current, stack);
        return { x: stack.x, y: stack.y, across: Math.max(margin, half.x + NUDGE), down: Math.max(margin, half.y + NUDGE) };
      }),
      ...counters.map(counter => ({ ...counterPosition(latest.current, counter), across: margin, down: margin })),
    ];
    const left = Math.min(...points.map(({ x, across }) => x - across));
    const right = Math.max(...points.map(({ x, across }) => x + across));
    const top = Math.min(...points.map(({ y, down }) => y - down));
    const bottom = Math.max(...points.map(({ y, down }) => y + down));
    const zoom = Math.min(1.1, clampZoom(Math.min(clientWidth / (right - left), clientHeight / (bottom - top))));
    setView({ zoom, x: clientWidth / 2 - ((left + right) / 2) * zoom, y: clientHeight / 2 - ((top + bottom) / 2) * zoom });
  }, []);

  // Fits on arrival, after each import, and when asked.
  useLayoutEffect(fitView, [fitRequest, fitView]);

  // The table changes size with the window and full screen. Fit again, or keep the player's own view centered.
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    let { clientWidth: width, clientHeight: height } = element;
    const observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = element;
      if (clientWidth === width && clientHeight === height) return;
      const dx = (clientWidth - width) / 2;
      const dy = (clientHeight - height) / 2;
      width = clientWidth;
      height = clientHeight;
      if (fitted.current) fitView();
      else setView(current => ({ ...current, x: current.x + dx, y: current.y + dy }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fitView]);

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
    setLifted(null);
  };

  const onPointerDown = (event: React.PointerEvent) => {
    heldPress.current = false;
    if (event.button !== 0 || !event.isPrimary || !(event.target instanceof Element)) return;
    const { target } = event;
    const handCard = target.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard;
    const start = { x: event.clientX, y: event.clientY };
    suppressClick.current = false;

    if (handCard) {
      press.current = { start, card: true, begin: () => ({ kind: 'hand', cardId: handCard, faceUp: true, rotation: 0, start, now: start }) };
      return;
    }
    const newCounter = target.closest<HTMLElement>('[data-new-counter]')?.dataset.newCounter;
    if (newCounter) {
      press.current = { start, begin: () => ({ kind: 'newCounter', label: newCounter, start, now: start }) };
      return;
    }
    if (!surface.current?.contains(target) || target.closest('[data-control]')) return;

    const counterId = target.closest<HTMLElement>('[data-counter]')?.dataset.counter;
    const stackId = target.closest<HTMLElement>('[data-stack]')?.dataset.stack;
    if (counterId) {
      press.current = {
        start,
        begin: () => ({ kind: 'counter', id: counterId, start, now: start }),
        timer: event.pointerType === 'touch' ? window.setTimeout(() => {
          press.current = null;
          suppressClick.current = true;
          heldPress.current = true;
          lowerCounter(counterId);
        }, LONG_PRESS_MS) : undefined,
      };
    } else if (stackId) {
      const stack = table.stacks.find(({ id }) => id === stackId);
      const ids = selection.includes(stackId) ? selection : [stackId];
      const moveWhole = (): Drag => {
        setSelected(ids);
        return { kind: 'stacks', ids, taken: false, start, now: start };
      };
      // Several selected stacks move together, so only a pile on its own gives up its top card.
      if (stack && (stack.cards.length > 1 || stack.role) && ids.length === 1) {
        const pile = { id: stackId, since: event.timeStamp, lifted: false };
        press.current = {
          start,
          card: true,
          pile,
          begin: () => {
            if (pile.lifted) return moveWhole();
            // The reducer names the new stack from this counter.
            const id = `s${table.nextId}`;
            act({ type: 'takeTop', stackId });
            setSelected([id]);
            // The press focused the pile, and keys act on what has focus: from here they are for the card.
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
            return { kind: 'stacks', ids: [id], taken: true, start, now: start };
          },
          timer: window.setTimeout(() => {
            pile.lifted = true;
            setLifted(stackId);
          }, LIFT_MS),
        };
        return;
      }
      press.current = {
        start,
        card: true,
        begin: moveWhole,
        timer: event.pointerType === 'touch' ? window.setTimeout(() => {
          press.current = null;
          suppressClick.current = true;
          heldPress.current = true;
          openStackMenu(stackId, start);
        }, LONG_PRESS_MS) : undefined,
      };
    } else {
      const boxing = event.shiftKey;
      press.current = { start, begin: () => (boxing ? { kind: 'box', start, now: start } : { kind: 'pan', from: view, start, now: start }) };
    }
  };

  // Only the first finger drags: `onPointerDown` ignores the others, so moving or lifting one must do nothing too.
  const onPointerMove = (event: React.PointerEvent) => {
    if (!event.isPrimary) return;
    const now = { x: event.clientX, y: event.clientY };
    if (press.current) {
      const { start, begin } = press.current;
      if (Math.hypot(now.x - start.x, now.y - start.y) < DRAG_THRESHOLD[event.pointerType === 'touch' ? 'touch' : 'mouse']) return;
      cancelPress();
      // Capture only once dragging, so plain clicks still reach buttons.
      event.currentTarget.setPointerCapture(event.pointerId);
      suppressClick.current = true;
      const next = begin();
      if (next.kind === 'pan') fitted.current = false;
      setDrag({ ...next, now });
      return;
    }
    if (drag) {
      // A drag that a key began has no capture yet.
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ ...drag, now });
      if (drag.kind === 'pan') setView({ ...drag.from, x: drag.from.x + now.x - drag.start.x, y: drag.from.y + now.y - drag.start.y });
      return;
    }
    if (event.target instanceof Element) {
      const counterId = event.target.closest<HTMLElement>('[data-counter]')?.dataset.counter;
      hovered.current = {
        counterId,
        // Over a counter, keys still act on the card that carries it.
        stackId: counterId ? table.counters.find(({ id }) => id === counterId)?.stackId
          : event.target.closest<HTMLElement>('[data-stack]')?.dataset.stack,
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

  const isOverTable = (point: Point): boolean => {
    const bounds = surface.current?.getBoundingClientRect();
    return bounds !== undefined && point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom;
  };

  const onPointerUp = (event: React.PointerEvent) => {
    if (!event.isPrimary) return;
    const { pile, start } = press.current ?? {};
    cancelPress();
    // A held pile might still be dragged, so its menu waits for the finger to lift.
    if (pile && start && event.pointerType === 'touch' && event.timeStamp - pile.since >= LONG_PRESS_MS) {
      suppressClick.current = true;
      heldPress.current = true;
      openStackMenu(pile.id, start);
      return;
    }
    if (!drag) return;
    setDrag(null);
    // What was just let go is under the pointer, though no move has said so yet.
    if (drag.kind === 'stacks') hovered.current = { stackId: drag.ids[0] };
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
        if (!isOverTable(now)) {
          // Back to the panel it came from; let go anywhere else, it stays where it was.
          if (document.elementFromPoint(now.x, now.y)?.closest('[data-panel]')) act({ type: 'removeCounter', counterId: drag.id });
          return;
        }
        const from = counterPosition(table, counter);
        act({ type: 'moveCounter', counterId: drag.id, x: from.x + dx, y: from.y + dy });
        return;
      }
      case 'newCounter':
        if (isOverTable(now)) act({ type: 'addCounter', label: drag.label, value: startingValue(drag.label), ...toTable(now) });
        return;
      case 'stacks': {
        const sameStep = hasChanged(drag);
        const hand = handAt(now);
        if (hand) {
          const cardIds = table.stacks.filter(({ id }) => drag.ids.includes(id)).flatMap(topFirst);
          act({ type: 'moveCards', cardIds, to: hand }, sameStep);
        } else if (!isOverTable(now)) {
          // Let go off the table: as if it was never picked up.
          if (sameStep) dispatch({ type: 'undo' });
        } else if (drag.taken && !drag.flipped && Math.hypot(dx, dy) < STACK_DISTANCE) {
          // Put back on its own pile, where a turned card lies straight again.
          dispatch({ type: 'undo' });
        } else {
          act({ type: 'drop', stackIds: drag.ids, dx, dy }, sameStep);
        }
        return;
      }
      case 'hand': {
        const hand = handAt(now);
        if (hand) {
          act({ type: 'moveCards', cardIds: [drag.cardId], to: hand });
          return;
        }
        if (!isOverTable(now)) return;
        // Landing it, then dropping it in place, joins a stack if it lands on one.
        const id = `s${table.nextId}`;
        act({ type: 'moveCards', cardIds: [drag.cardId], to: { kind: 'table', ...toTable(now), faceUp: drag.faceUp, rotation: drag.rotation } });
        act({ type: 'drop', stackIds: [id], dx: 0, dy: 0 }, true);
        // Keys pressed now are for the card just put down.
        hovered.current = { stackId: id };
        setSelected([id]);
      }
    }
  };

  /** The system took the finger away, so whatever the drag had already changed goes back. */
  const onPointerCancel = (event: React.PointerEvent) => {
    if (!event.isPrimary) return;
    cancelPress();
    if (drag?.kind === 'stacks' && hasChanged(drag)) dispatch({ type: 'undo' });
    setDrag(null);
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
    const counterId = event.target.closest<HTMLElement>('[data-counter]')?.dataset.counter;
    if (counterId) {
      event.preventDefault();
      // A press still pending here is a finger, whose release must not raise the number again.
      if (press.current) suppressClick.current = true;
      cancelPress();
      lowerCounter(counterId);
      return;
    }
    const stackId = event.target.closest<HTMLElement>('[data-stack]')?.dataset.stack;
    const cardId = event.target.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard;
    if (!stackId && !cardId) return;
    event.preventDefault();
    // A finger still on a pile may be about to drag it.
    if (press.current?.pile) return;
    cancelPress();
    // A keyboard-opened menu reports no useful pointer position.
    const bounds = event.target.getBoundingClientRect();
    const point = event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: bounds.left, y: bounds.top };
    if (cardId) setMenu({ kind: 'hand', cardId, ...point });
    else if (stackId) openStackMenu(stackId, point);
  };

  /* ---------- Keyboard ---------- */

  /** Into the hand being shown. A hand has no deck of its own, so without a pile nothing is drawn. */
  const drawFrom = (stackId: string | undefined, count: number) => {
    const stack = table.stacks.find(({ id }) => id === stackId);
    if (stack) act({ type: 'moveCards', cardIds: topFirst(stack).slice(0, count), to: { kind: 'hand', hand: table.activeHand } });
  };

  /** One less; a counter without a number is one thing, so it goes. */
  const lowerCounter = (counterId: string) => {
    const counter = table.counters.find(({ id }) => id === counterId);
    act(counter?.value === null ? { type: 'removeCounter', counterId } : { type: 'changeCounter', counterId, by: -1 });
  };

  /** The health tracker that digits go to: the one under the pointer, or the focused one until the pointer moves. */
  const healthToType = (event: KeyboardEvent) => {
    const id = 'counterId' in hovered.current ? hovered.current.counterId
      : event.target instanceof Element ? event.target.closest<HTMLElement>('[data-counter]')?.dataset.counter : undefined;
    return table.counters.find(counter => counter.id === id && counterKind(counter) === 'health');
  };

  const typeHealth = ({ id, value }: Counter, digit: string) => {
    const joins = typed.current.counterId === id && Date.now() - typed.current.at < TYPING_MS && typed.current.text.length < 3;
    const text = joins ? typed.current.text + digit : digit;
    typed.current = { counterId: id, text, at: Date.now() };
    act({ type: 'changeCounter', counterId: id, by: Number(text) - (value ?? 0) }, joins);
  };

  const onCounterKey = (event: React.KeyboardEvent, counterId: string) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const by = ['ArrowUp', 'ArrowRight', '+', '=', 'Enter', ' '].includes(event.key) ? 1
      : ['ArrowDown', 'ArrowLeft', '-'].includes(event.key) ? -1 : 0;
    const counter = table.counters.find(({ id }) => id === counterId);
    if (by !== 0 && counter?.value !== null) act({ type: 'changeCounter', counterId, by });
    else if (by > 0 && counter && counterKind(counter) === 'status' && !event.key.startsWith('Arrow')) setEnlarged(counterId);
    else if (event.key === 'Delete' || event.key === 'Backspace') act({ type: 'removeCounter', counterId });
    else return;
    event.preventDefault();
    // Otherwise the same key would also move the selected cards.
    event.stopPropagation();
  };

  /** Delete: a counter goes away, cards go to the trash. What was pointed at last comes first, then what the other keys act on. */
  const onDelete = (event: KeyboardEvent, stackIds: string[]) => {
    event.preventDefault();
    if (event.repeat) return;
    const { counterId, cardId, stackId } = hovered.current;
    const toTrash = (cardIds: string[]) => { if (cardIds.length > 0) act({ type: 'moveCards', cardIds, to: { kind: 'trash' } }); };
    if (counterId) {
      if (table.counters.some(({ id }) => id === counterId)) act({ type: 'removeCounter', counterId });
      return;
    }
    const focusedCard = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-hand-card]')?.dataset.handCard : undefined;
    const handCard = cardId ?? (stackId ? undefined : focusedCard);
    if (handCard) {
      if (table.hands.flat().some(({ id }) => id === handCard)) toTrash([handCard]);
      return;
    }
    // The card under the pointer is already gone, so a second press must not reach for something else.
    if (stackId && !present.has(stackId)) return;
    toTrash(table.stacks.filter(({ id }) => stackIds.includes(id)).flatMap(topFirst));
  };

  /** Turns a held stack about the pointer, not its middle, by moving where the drag began. Otherwise its corner would swing away. */
  const pivot = ({ start, now }: Drag, stack: Stack, by: 90 | -90): Point => {
    const pointer = toTable(now);
    const x = pointer.x - stack.x - (now.x - start.x) / view.zoom;
    const y = pointer.y - stack.y - (now.y - start.y) / view.zoom;
    const after = by === 90 ? { x: -y, y: x } : { x: y, y: -x };
    return { x: start.x - (x - after.x) * view.zoom, y: start.y - (y - after.y) * view.zoom };
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') fullScreen.onEscape();
    const heldKey = event.ctrlKey || event.metaKey || event.altKey ? '' : event.key.toLowerCase();
    const isDelete = heldKey === 'delete' || heldKey === 'backspace';
    const actsOnHeld = isDelete || ['f', 'q', 'e'].includes(heldKey);
    // Cards grabbed but not yet moved: the key starts the drag, so it acts on a pile's top card and not the pile.
    const grabbed = actsOnHeld && press.current?.card ? press.current : null;
    if (drag || grabbed) {
      if (!actsOnHeld) return;
      event.preventDefault();
      if (event.repeat) return;
      if (grabbed) {
        cancelPress();
        suppressClick.current = true;
      }
      const moving = grabbed ? grabbed.begin() : drag;
      const by = heldKey === 'q' ? -90 : 90;
      if (isDelete) {
        if (moving?.kind !== 'stacks' && moving?.kind !== 'hand') return;
        const held = moving.kind === 'hand' ? [moving.cardId] : table.stacks.filter(({ id }) => moving.ids.includes(id)).flatMap(topFirst);
        // A card just taken is not in this render's table yet: it is the top one of its pile.
        const pile = table.stacks.find(({ id }) => id === grabbed?.pile?.id);
        act({ type: 'moveCards', cardIds: held.length > 0 || !pile ? held : [topCard(pile).id], to: { kind: 'trash' } },
          moving.kind === 'stacks' && hasChanged(moving));
        setDrag(null);
        // Gone, so another press does nothing until the pointer finds something else.
        hovered.current = moving.kind === 'hand' ? { cardId: moving.cardId } : { stackId: moving.ids[0] };
      } else if (moving?.kind === 'hand') {
        setDrag(heldKey === 'f' ? { ...moving, faceUp: !moving.faceUp } : { ...moving, rotation: turned(moving.rotation, by) });
      } else if (moving?.kind === 'stacks' && heldKey === 'f') {
        act({ type: 'flip', stackIds: moving.ids }, hasChanged(moving));
        setDrag({ ...moving, flipped: true });
      } else if (moving?.kind === 'stacks') {
        act({ type: 'rotate', stackIds: moving.ids, by }, hasChanged(moving));
        // A card just taken is not in this render's table yet, but lies where its pile does.
        const stack = moving.ids.length === 1
          ? table.stacks.find(({ id }) => id === moving.ids[0]) ?? table.stacks.find(({ id }) => id === grabbed?.pile?.id) : undefined;
        setDrag({ ...moving, turned: true, start: stack ? pivot(moving, stack, by) : moving.start });
      }
      return;
    }
    if (isTyping(event.target)) return;
    const focused = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-stack]')?.dataset.stack : undefined;
    const over = hovered.current.stackId && present.has(hovered.current.stackId) ? hovered.current.stackId : undefined;
    const pointed = focused ?? over;
    const targets = pointed && !selection.includes(pointed) ? [pointed] : selection;
    const key = event.key.toLowerCase();
    const handled = () => event.preventDefault();

    if (event.ctrlKey || event.metaKey) {
      if (key === 'z') { handled(); step(event.shiftKey ? 'redo' : 'undo'); }
      if (key === 'y') { handled(); step('redo'); }
      return;
    }
    if (event.key === 'Alt') {
      handled();
      const stack = table.stacks.find(({ id }) => id === pointed);
      const counterId = (event.target instanceof Element && event.target.closest<HTMLElement>('[data-counter]')?.dataset.counter)
        || hovered.current.counterId;
      if (table.counters.some(counter => counter.id === counterId && counterKind(counter) === 'status')) setEnlarged(counterId as string);
      else setEnlarged(hovered.current.cardId ?? (stack ? topCard(stack).id : null));
      return;
    }
    if (event.altKey) return;

    const health = !event.shiftKey && /^\d$/.test(event.key) ? healthToType(event) : undefined;
    if (health) {
      if (!event.repeat) typeHealth(health, event.key);
      handled();
      return;
    }

    const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
    if (digit) {
      if (event.shiftKey) dispatch({ type: 'switchHand', hand: Number(digit) - 1 });
      else if (!event.repeat) drawFrom(pointed ?? (selection.length === 1 ? selection[0] : undefined), Number(digit));
      handled();
      return;
    }
    if (isDelete) {
      onDelete(event, targets);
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
  const enlargedStatus = table.counters.find(({ id }) => id === enlarged);
  const draggedHandCard = drag?.kind === 'hand' ? everyCard.find(card => card.id === drag.cardId) : undefined;
  const bounds = drag?.kind === 'box' ? {
    left: Math.min(drag.start.x, drag.now.x), top: Math.min(drag.start.y, drag.now.y),
    width: Math.abs(drag.now.x - drag.start.x), height: Math.abs(drag.now.y - drag.start.y),
  } : null;

  const viewCenter = (): Point => {
    const { clientWidth = 0, clientHeight = 0 } = surface.current ?? {};
    return { x: (clientWidth / 2 - view.x) / view.zoom, y: (clientHeight / 2 - view.y) / view.zoom };
  };

  /** Without dragging: onto the one selected card, or else the middle of the view. */
  const addCounter = (label: string) => {
    const card = selection.length === 1 ? table.stacks.find(({ id }) => id === selection[0]) : undefined;
    const center = viewCenter();
    const spot = openCounterSpot(table, card?.x ?? center.x, card?.y ?? center.y);
    act({ type: 'addCounter', label, value: startingValue(label), stackId: card?.id, ...spot });
  };

  return (
    <div
      ref={root}
      className={styles.play}
      data-fills-window={fullScreen.mode === 'window' || undefined}
      style={{ '--card-shape': `${CARD_WIDTH} / ${CARD_HEIGHT}` } as React.CSSProperties}
      // Keys act on what was chosen last: focus here, or the pointer once it moves.
      onFocusCapture={() => { hovered.current = {}; }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClickCapture={onClickCapture}
      onContextMenuCapture={event => {
        if (!heldPress.current) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onContextMenu={onContextMenu}
    >
      <p role="status" className={sharedStyles.visuallyHidden}>{lastRun > 0 && <span key={lastRun}>Shuffled</span>}</p>
      <div className={styles.panel} data-panel="">
        {saved.unreadable && <p role="status" className={styles.problem}>Your saved table could not be read, so this one starts empty.</p>}
        {!canSave && <p role="status" className={styles.problem}>This browser is not saving the table. It will be lost when you leave.</p>}
        <AddCards
          initialLink={initialLink}
          onImport={payload => { act({ type: 'import', payload, x: 0, y: 0 }); setFitRequest(count => count + 1); }}
        />
        <div className={styles.tools} role="toolbar" aria-label="Table">
          <button type="button" disabled={history.past.length === 0} onClick={() => step('undo')}>Undo</button>
          <button type="button" disabled={history.future.length === 0} onClick={() => step('redo')}>Redo</button>
          <button type="button" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.25)}>−</button>
          <button type="button" aria-label="Zoom in" onClick={() => zoomAt(1.25)}>+</button>
          <button type="button" onClick={() => setFitRequest(count => count + 1)}>Show all</button>
          <button type="button" onClick={fullScreen.toggle}>{fullScreen.mode ? 'Exit full screen' : 'Full screen'}</button>
          <button
            type="button"
            disabled={selection.length === 0}
            onClick={event => {
              const { left, bottom } = event.currentTarget.getBoundingClientRect();
              setMenu({ kind: 'stacks', ids: selection, x: left, y: bottom });
            }}
          >Actions{selection.length > 1 && ` (${selection.length})`}</button>
          <button
            type="button"
            disabled={table.trash.length === 0}
            onClick={() => setLooking({ stackId: null, center: viewCenter(), cardIds: table.trash.map(({ id }) => id) })}
          >Trash ({table.trash.length})</button>
          <button type="button" disabled={everyCard.length === 0 && table.trash.length === 0} onClick={() => act({ type: 'clear' })}>Clear table</button>
        </div>
        <section className={styles.palette} aria-label="Counters" title="Drag onto the table, or click to add to the selected card">
          {[...COUNTER_TYPES, ACCELERATION].map(name => (
            <button key={name} type="button" data-new-counter={name} aria-label={`Add ${name} counter`} onClick={() => addCounter(name)}>
              <CounterToken label={name} value={startingValue(name)} />
              {name}
            </button>
          ))}
          {[FIRST_PLAYER, HEALTH].map(name => (
            <button
              key={name} type="button" data-new-counter={name} data-small="" title={name}
              aria-label={name === HEALTH ? 'Add Health tracker' : 'Add First player token'} onClick={() => addCounter(name)}
            >
              <CounterToken label={name} value={startingValue(name)} />
            </button>
          ))}
          {STATUS_CARDS.map(name => (
            <button key={name} type="button" data-new-counter={name} data-status="" aria-label={`Add ${name} status card`} onClick={() => addCounter(name)}>
              <CounterToken label={name} value={null} />
            </button>
          ))}
        </section>
        <HandTray
          table={table}
          draggedCardId={drag?.kind === 'hand' ? drag.cardId : null}
          onAction={act}
          onSwitch={hand => dispatch({ type: 'switchHand', hand })}
          onOpenCard={(cardId, element) => {
            const { left, top } = element.getBoundingClientRect();
            setMenu({ kind: 'hand', cardId, x: left, y: top });
          }}
          seed={randomSeed}
        />
        <details className={styles.help}>
          <summary>Controls</summary>
          <ul>
            <li>Drag a card to move it. Drop it on the middle of another to stack them.</li>
            <li>Drag a pile to take its top card. Hold it for a second, then drag, to move the whole pile.</li>
            <li>Shift and drag the table to select several.</li>
            <li>Drag a counter onto a card or the table. A click adds it to the selected card.</li>
            <li>Click a counter to raise it. Right-click or long-press to lower it, or to remove one without a number. Drag it back here to remove it.</li>
            <li>Point at a health tracker and type a number to set it.</li>
            <li>There is one first player token, so adding it again moves it.</li>
            <li>A status card hangs below the card you drop it on. Click it, or hold Alt, to read it.</li>
            <li>Right-click or long-press a card, or press Enter, for every action.</li>
            <li>F flips, and goes through all three forms of a card that opens, such as Ant-Man. Q and E turn. All three work even while you hold a card or pile. Delete sends cards to the trash, and the Trash button gets them back. R shuffles. 1 to 9 draws that many from the pile you point at. Arrows move. Hold Alt to enlarge.</li>
            <li>Shift+1 to Shift+5 switches hands. Ctrl+Z undoes.</li>
          </ul>
          <p>Decklists know cards through {NEWEST_PACK}.</p>
        </details>
      </div>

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
          <div className={styles.emptyTable}>
            <p>The table is empty. Paste a page link or a decklist to start.</p>
            <button type="button" data-control="" onClick={() => root.current?.querySelector('textarea')?.focus()}>Add cards</button>
          </div>
        )}
        <div className={styles.world} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
          {inDomOrder.map(stack => {
            const side = visibleSide(table, topCard(stack));
            const { width, height } = stackSize(table, stack);
            const dragged = isDragged(stack.id);
            const shuffle = shuffles.find(({ stackId }) => stackId === stack.id);
            const card = <CardView side={side} back={cardBack(table, topCard(stack))} turned={isArtTurned(table, stack)} />;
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
                data-lifted={lifted === stack.id || undefined}
                data-shuffling={(shuffle && !shuffle.still) || undefined}
                style={{
                  width, height, transform: `translate(${x}px, ${y}px) rotate(${stack.rotation}deg)`,
                  zIndex: dragged || shuffle ? layers.size + 1 : layers.get(stack.id),
                }}
              >
                {card}
                {shuffle && !shuffle.still && (
                  // Every card copies the one on top, so a shuffle shows nothing that was hidden.
                  <span key={shuffle.run} className={styles.riffle} data-riffle="">
                    {Array.from({ length: RIFFLE.cards }, (_, index) => (
                      <span
                        key={index}
                        data-half={index % 2 ? 'right' : 'left'}
                        style={{ animationDuration: `${RIFFLE.flight}ms`, animationDelay: `${index * RIFFLE.stagger}ms` }}
                      >{card}</span>
                    ))}
                  </span>
                )}
                {shuffle?.still && (
                  <span
                    className={styles.shuffled}
                    // Upright and full size however the pile is turned or zoomed.
                    style={{ transform: `translate(-50%, -50%) rotate(${-stack.rotation}deg) scale(${1 / view.zoom})` }}
                  >Shuffled{shuffle.times > 1 && ` ×${shuffle.times}`}</span>
                )}
                {(stack.cards.length > 1 || stack.role) && (
                  <span className={styles.count} style={{ transform: `rotate(${-stack.rotation}deg)` }}>
                    {stack.cards.length}
                  </span>
                )}
              </div>
            );
          })}
          {table.counters.map(counter => {
            const position = counterPosition(table, counter);
            const moves = offset && ((drag?.kind === 'counter' && drag.id === counter.id) || isDragged(counter.stackId));
            const kind = counterKind(counter);
            const shared = {
              className: styles.counter,
              tabIndex: 0,
              'aria-label': counter.label,
              'data-counter': counter.id,
              'data-kind': kind,
              onKeyDown: (event: React.KeyboardEvent) => onCounterKey(event, counter.id),
              'data-dragged': moves || undefined,
              // A status card reaches past its own card, so tokens stay on top of it.
              style: { zIndex: layers.size + (kind === 'status' ? 2 : 3), transform: `translate(${position.x + (moves ? offset.x : 0)}px, ${position.y + (moves ? offset.y : 0)}px) translate(-50%, -50%)` },
            };
            return counter.value === null ? (
              <div
                key={counter.id}
                title={`${kind === 'status' ? 'Click to enlarge, drag' : 'Drag'} to move. Right-click, long-press or press Delete to remove`}
                {...(kind === 'status' ? { role: 'button', onClick: () => setEnlarged(counter.id) } : { role: 'group' })}
                {...shared}
              >
                <CounterToken {...counter} />
                {kind === 'general' && <span className={styles.counterName}>{counter.label}</span>}
              </div>
            ) : (
              <div
                key={counter.id}
                role="spinbutton"
                aria-valuenow={counter.value}
                aria-valuemin={0}
                aria-valuemax={999}
                title={`Click to raise, right-click to lower, ${kind === 'health' ? 'type a number to set it, ' : ''}drag to move`}
                onClick={() => act({ type: 'changeCounter', counterId: counter.id, by: 1 })}
                {...shared}
              >
                <CounterToken {...counter} />
                {![...COUNTER_TYPES, HEALTH].includes(counter.label) && <span className={styles.counterName}>{counter.label}</span>}
              </div>
            );
          })}
        </div>
      </div>

      {bounds && <div className={styles.box} style={bounds} />}
      {drag && draggedHandCard && (
        <div
          className={styles.ghost}
          style={{
            left: drag.now.x, top: drag.now.y, width: CARD_WIDTH * view.zoom,
            transform: `translate(-50%, -50%) rotate(${drag.kind === 'hand' ? drag.rotation : 0}deg)`,
          }}
        >
          <CardView
            side={visibleSide(table, { ...draggedHandCard, faceUp: drag.kind !== 'hand' || drag.faceUp })}
            back={cardBack(table, draggedHandCard)}
          />
        </div>
      )}
      {drag?.kind === 'newCounter' && (
        <div className={styles.counterGhost} style={{ left: drag.now.x, top: drag.now.y, transform: `translate(-50%, -50%) scale(${view.zoom})` }}>
          <CounterToken label={drag.label} value={startingValue(drag.label)} />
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
            if (stack) setLooking({ stackId, center: stack, cardIds: count === 'all' ? topFirst(stack) : topFirst(stack).slice(0, count) });
          }}
          onClose={() => setMenu(null)}
          seed={randomSeed}
        />
      )}
      {looking && (
        <PileDialog table={table} {...looking} onAction={act} onClose={() => setLooking(null)} seed={randomSeed} />
      )}
      {enlargedStatus && (
        <button type="button" className={styles.enlarged} aria-label={`${enlargedStatus.label}, enlarged. Close`} onClick={() => setEnlarged(null)}>
          <CounterToken {...enlargedStatus} />
        </button>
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
