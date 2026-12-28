import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { readStored, writeStored } from '@/utils/browserStorage';
import {
  Action, CARD_HEIGHT, CARD_WIDTH, Counter, Destination, Rotation, STACK_DISTANCE, Stack, Table, canTakeTop, cardBack, cardsInPlay,
  counterKind, counterPosition, historyReducer, nextStackId, openCounterSpot, parseTable, shuffledPile, stackById, startHistory,
  startingValue, topCard, topFirst, turned, visibleSide,
} from '@/play/table';
import { HeldKey, TableKey, isHeldKey, tableKey } from '@/play/tableKeys';
import ActionMenu, { MenuTarget } from './ActionMenu';
import AddCards from './AddCards';
import CardView from './CardView';
import ControlsHelp from './ControlsHelp';
import CounterPalette from './CounterPalette';
import CounterToken from './CounterToken';
import HandTray from './HandTray';
import PileDialog from './PileDialog';
import TableCounter from './TableCounter';
import TableStack from './TableStack';
import { useFullScreen } from './useFullScreen';
import { useShuffles } from './useShuffles';
import { Point, View, useTableView } from './useTableView';
import sharedStyles from '@/styles/Shared.module.css';
import styles from './PlayArea.module.css';

const TABLE_KEY = 'octobot-play-table';
const SAVE_DELAY_MS = 400;
/** How far a press may stray before it is a drag. A finger never holds quite still. */
const DRAG_THRESHOLD = { mouse: 5, touch: 10 };
const LONG_PRESS_MS = 500;
/** Holding a pile this long picks up all of it; dragging sooner takes its top card. */
const LIFT_MS = 1000;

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

/** `card` is set when it holds cards, so keys can act on them. */
interface Press { start: Point; begin: () => Drag; card?: boolean; timer?: number; pile?: { id: string; since: number; lifted: boolean } }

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
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('input, textarea, select, dialog, [role="dialog"]') !== null;

type Marker = 'stack' | 'counter' | 'handCard' | 'handTab' | 'newCounter';
const MARKER_ATTRIBUTE: Record<Marker, string> = {
  stack: 'data-stack', counter: 'data-counter', handCard: 'data-hand-card', handTab: 'data-hand-tab', newCounter: 'data-new-counter',
};
/** The ID an element or its nearest marked ancestor carries, such as the stack it belongs to. */
const markedId = (target: EventTarget | null | undefined, marker: Marker): string | undefined =>
  (target instanceof Element ? target.closest<HTMLElement>(`[${MARKER_ATTRIBUTE[marker]}]`)?.dataset[marker] : undefined);

/** Loaded only in the browser, so the saved table can be read before the first render. */
const PlayArea: React.FC<{ initialLink: string | null }> = ({ initialLink }) => {
  const [saved] = useState(loadTable);
  const [history, dispatch] = useReducer(historyReducer, undefined, () => startHistory(saved.table ?? undefined));
  const table = history.present;

  const [selected, setSelected] = useState<string[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [looking, setLooking] = useState<{ stackId: string | null; center: Point; cardIds: string[] } | null>(null);
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [canSave, setCanSave] = useState(true);

  const root = useRef<HTMLDivElement>(null);
  const fullScreen = useFullScreen(root);
  /** What the pointer is over, for keyboard shortcuts. Never rendered. */
  const hovered = useRef<{ stackId?: string; cardId?: string; counterId?: string }>({});
  /** The press in progress, before it has moved far enough to be a drag. */
  const press = useRef<Press | null>(null);
  /** The number being typed on a health tracker, so a second digit joins the first. */
  const typed = useRef({ counterId: '', text: '', at: 0 });
  /** The pile held long enough to move whole, shown before it moves. */
  const [lifted, setLifted] = useState<string | null>(null);
  const suppressClick = useRef(false);
  /** Set when a held finger has done its work, as the browser may report the same hold as a right-click. */
  const heldPress = useRef(false);

  const { shuffles, lastRun, showShuffle, stopShuffles } = useShuffles();
  /** `currentTable` gives the table as of the last render, for callbacks and for saving on the way out. */
  const { surface, currentTable, view, setView, zoomAt, toTable, viewCenter, release: releaseView, requestFit } = useTableView(table);

  const act = useCallback((action: Action, sameStep = false) => {
    const shuffled = shuffledPile(currentTable(), action);
    if (shuffled) showShuffle(shuffled);
    dispatch({ type: 'do', action, sameStep });
  }, [currentTable, showShuffle]);
  /** A shuffle still playing would look like the undo or redo shuffled. */
  const step = (type: 'undo' | 'redo') => {
    stopShuffles();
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
  useEffect(() => () => { writeStored(TABLE_KEY, currentTable()); }, [currentTable]);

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

  /** A finger held still does `fire` instead of a click. A mouse waits for its button. */
  const longPress = (event: React.PointerEvent, fire: () => void) => (event.pointerType === 'touch' ? window.setTimeout(() => {
    press.current = null;
    suppressClick.current = true;
    heldPress.current = true;
    fire();
  }, LONG_PRESS_MS) : undefined);

  const onPointerDown = (event: React.PointerEvent) => {
    heldPress.current = false;
    if (event.button !== 0 || !event.isPrimary || !(event.target instanceof Element)) return;
    const { target } = event;
    const handCard = markedId(target, 'handCard');
    const start = { x: event.clientX, y: event.clientY };
    suppressClick.current = false;

    if (handCard) {
      press.current = { start, card: true, begin: () => ({ kind: 'hand', cardId: handCard, faceUp: true, rotation: 0, start, now: start }) };
      return;
    }
    const newCounter = markedId(target, 'newCounter');
    if (newCounter) {
      press.current = { start, begin: () => ({ kind: 'newCounter', label: newCounter, start, now: start }) };
      return;
    }
    if (!surface.current?.contains(target) || target.closest('[data-control]')) return;

    const counterId = markedId(target, 'counter');
    const stackId = markedId(target, 'stack');
    if (counterId) {
      press.current = {
        start,
        begin: () => ({ kind: 'counter', id: counterId, start, now: start }),
        timer: longPress(event, () => lowerCounter(counterId)),
      };
    } else if (stackId) {
      const stack = stackById(table, stackId);
      const ids = selection.includes(stackId) ? selection : [stackId];
      const moveWhole = (): Drag => {
        setSelected(ids);
        return { kind: 'stacks', ids, taken: false, start, now: start };
      };
      // Several selected stacks move together, so only a pile on its own gives up its top card.
      if (stack && canTakeTop(stack) && ids.length === 1) {
        const pile = { id: stackId, since: event.timeStamp, lifted: false };
        press.current = {
          start,
          card: true,
          pile,
          begin: () => {
            if (pile.lifted) return moveWhole();
            const id = nextStackId(table);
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
        timer: longPress(event, () => openStackMenu(stackId, start)),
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
      if (next.kind === 'pan') releaseView();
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
      const counterId = markedId(event.target, 'counter');
      hovered.current = {
        counterId,
        // Over a counter, keys still act on the card that carries it.
        stackId: counterId ? table.counters.find(({ id }) => id === counterId)?.stackId : markedId(event.target, 'stack'),
        cardId: markedId(event.target, 'handCard'),
      };
    }
  };

  /** A hand under the pointer, and the place in it when hovering one of its cards. */
  const handAt = (point: Point): Extract<Destination, { kind: 'hand' }> | null => {
    const element = document.elementFromPoint(point.x, point.y);
    const tab = markedId(element, 'handTab');
    if (tab !== undefined) return { kind: 'hand', hand: Number(tab) };
    if (!element?.closest('[data-hand-drop]')) return null;
    const cardId = markedId(element, 'handCard');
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
        const id = nextStackId(table);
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
    const stackId = markedId(event.target, 'stack');
    if (!stackId) setSelected([]);
    else if (event.shiftKey || event.ctrlKey || event.metaKey) {
      setSelected(selection.includes(stackId) ? selection.filter(id => id !== stackId) : [...selection, stackId]);
    } else setSelected([stackId]);
  };

  const onContextMenu = (event: React.MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const counterId = markedId(event.target, 'counter');
    if (counterId) {
      event.preventDefault();
      // A press still pending here is a finger, whose release must not raise the number again.
      if (press.current) suppressClick.current = true;
      cancelPress();
      lowerCounter(counterId);
      return;
    }
    const stackId = markedId(event.target, 'stack');
    const cardId = markedId(event.target, 'handCard');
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
    const stack = stackById(table, stackId);
    if (stack) act({ type: 'moveCards', cardIds: topFirst(stack).slice(0, count), to: { kind: 'hand', hand: table.activeHand } });
  };

  /** One less; a counter without a number is one thing, so it goes. */
  const lowerCounter = (counterId: string) => {
    const counter = table.counters.find(({ id }) => id === counterId);
    act(counter?.value === null ? { type: 'removeCounter', counterId } : { type: 'changeCounter', counterId, by: -1 });
  };

  /** The health tracker that digits go to: the one under the pointer, or the focused one until the pointer moves. */
  const healthToType = (event: KeyboardEvent) => {
    const id = 'counterId' in hovered.current ? hovered.current.counterId : markedId(event.target, 'counter');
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
    if (event.repeat) return;
    const { counterId, cardId, stackId } = hovered.current;
    const toTrash = (cardIds: string[]) => { if (cardIds.length > 0) act({ type: 'moveCards', cardIds, to: { kind: 'trash' } }); };
    if (counterId) {
      if (table.counters.some(({ id }) => id === counterId)) act({ type: 'removeCounter', counterId });
      return;
    }
    const focusedCard = markedId(event.target, 'handCard');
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

  /** A key for cards being dragged, or `grabbed` but not yet moved: then it starts the drag, so it acts on a pile's top card and not the pile. */
  const onHeldKey = (event: KeyboardEvent, key: HeldKey, grabbed: Press | null) => {
    event.preventDefault();
    if (event.repeat) return;
    if (grabbed) {
      cancelPress();
      suppressClick.current = true;
    }
    const moving = grabbed ? grabbed.begin() : drag;
    if (moving?.kind !== 'stacks' && moving?.kind !== 'hand') return;

    if (key.kind === 'delete') {
      const held = moving.kind === 'hand' ? [moving.cardId] : table.stacks.filter(({ id }) => moving.ids.includes(id)).flatMap(topFirst);
      // A card just taken is not in this render's table yet: it is the top one of its pile.
      const pile = stackById(table, grabbed?.pile?.id);
      act({ type: 'moveCards', cardIds: held.length > 0 || !pile ? held : [topCard(pile).id], to: { kind: 'trash' } },
        moving.kind === 'stacks' && hasChanged(moving));
      setDrag(null);
      // Gone, so another press does nothing until the pointer finds something else.
      hovered.current = moving.kind === 'hand' ? { cardId: moving.cardId } : { stackId: moving.ids[0] };
    } else if (moving.kind === 'hand') {
      setDrag(key.kind === 'flip' ? { ...moving, faceUp: !moving.faceUp } : { ...moving, rotation: turned(moving.rotation, key.by) });
    } else if (key.kind === 'flip') {
      act({ type: 'flip', stackIds: moving.ids }, hasChanged(moving));
      setDrag({ ...moving, flipped: true });
    } else {
      act({ type: 'rotate', stackIds: moving.ids, by: key.by }, hasChanged(moving));
      // A card just taken is not in this render's table yet, but lies where its pile does.
      const stack = moving.ids.length === 1
        ? stackById(table, moving.ids[0]) ?? stackById(table, grabbed?.pile?.id) : undefined;
      setDrag({ ...moving, turned: true, start: stack ? pivot(moving, stack, key.by) : moving.start });
    }
  };

  /** A key with nothing held. Returns whether it did anything, or else the browser may have it. */
  const onTableKey = (event: KeyboardEvent, key: TableKey): boolean => {
    const focused = markedId(event.target, 'stack');
    const over = hovered.current.stackId && present.has(hovered.current.stackId) ? hovered.current.stackId : undefined;
    const pointed = focused ?? over;
    const targets = pointed && !selection.includes(pointed) ? [pointed] : selection;

    switch (key.kind) {
      case 'undo': case 'redo':
        step(key.kind);
        return true;
      case 'enlarge': {
        const stack = stackById(table, pointed);
        const counterId = markedId(event.target, 'counter') || hovered.current.counterId;
        if (table.counters.some(counter => counter.id === counterId && counterKind(counter) === 'status')) setEnlarged(counterId as string);
        else setEnlarged(hovered.current.cardId ?? (stack ? topCard(stack).id : null));
        return true;
      }
      case 'number': {
        const health = key.typed === null ? undefined : healthToType(event);
        if (health && key.typed !== null) {
          if (!event.repeat) typeHealth(health, key.typed);
          return true;
        }
        if (key.count === null) return false;
        if (!event.repeat) drawFrom(pointed ?? (selection.length === 1 ? selection[0] : undefined), key.count);
        return true;
      }
      case 'switchHand':
        dispatch({ type: 'switchHand', hand: key.hand });
        return true;
      case 'delete':
        onDelete(event, targets);
        return true;
      case 'deselect':
        setSelected([]);
        setEnlarged(null);
        return false;
      case 'flip':
        if (targets.length === 0) return false;
        act({ type: 'flip', stackIds: targets });
        return true;
      case 'turn':
        if (targets.length === 0) return false;
        act({ type: 'rotate', stackIds: targets, by: key.by });
        return true;
      case 'nudge':
        if (targets.length === 0) return false;
        act({ type: 'drop', stackIds: targets, dx: key.dx, dy: key.dy });
        return true;
      case 'shuffle':
        if (targets.length !== 1) return false;
        act({ type: 'shuffle', stackId: targets[0], seed: randomSeed() });
        return true;
      case 'open': {
        if (!focused) return false;
        const bounds = (event.target as Element).getBoundingClientRect();
        openStackMenu(focused, { x: bounds.left, y: bounds.top });
        return true;
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') fullScreen.onEscape();
    const key = tableKey(event);
    const grabbed = isHeldKey(key) && press.current?.card ? press.current : null;
    if (drag || grabbed) {
      if (isHeldKey(key)) onHeldKey(event, key, grabbed);
      return;
    }
    if (!key || isTyping(event.target)) return;
    if (onTableKey(event, key)) event.preventDefault();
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
  const everyCard = cardsInPlay(table);
  const enlargedCard = enlarged ? everyCard.find(card => card.id === enlarged) : undefined;
  const enlargedSide = enlargedCard ? visibleSide(table, enlargedCard) : null;
  const enlargedStatus = table.counters.find(({ id }) => id === enlarged);
  const draggedHandCard = drag?.kind === 'hand' ? everyCard.find(card => card.id === drag.cardId) : undefined;
  const bounds = drag?.kind === 'box' ? {
    left: Math.min(drag.start.x, drag.now.x), top: Math.min(drag.start.y, drag.now.y),
    width: Math.abs(drag.now.x - drag.start.x), height: Math.abs(drag.now.y - drag.start.y),
  } : null;

  /** Without dragging: onto the one selected card, or else the middle of the view. */
  const addCounter = (label: string) => {
    const card = selection.length === 1 ? stackById(table, selection[0]) : undefined;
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
          onImport={payload => { act({ type: 'import', payload, x: 0, y: 0 }); requestFit(); }}
        />
        <div className={styles.tools} role="toolbar" aria-label="Table">
          <button type="button" disabled={history.past.length === 0} onClick={() => step('undo')}>Undo</button>
          <button type="button" disabled={history.future.length === 0} onClick={() => step('redo')}>Redo</button>
          <button type="button" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.25)}>−</button>
          <button type="button" aria-label="Zoom in" onClick={() => zoomAt(1.25)}>+</button>
          <button type="button" onClick={requestFit}>Show all</button>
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
        <CounterPalette onAdd={addCounter} />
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
        <ControlsHelp />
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
            const dragged = isDragged(stack.id);
            const shuffle = shuffles.find(({ stackId }) => stackId === stack.id);
            return (
              <TableStack
                key={stack.id}
                table={table}
                stack={stack}
                selected={selection.includes(stack.id)}
                lifted={lifted === stack.id}
                offset={dragged ? offset : null}
                zIndex={dragged || shuffle ? layers.size + 1 : layers.get(stack.id) ?? 0}
                zoom={view.zoom}
                shuffle={shuffle}
              />
            );
          })}
          {table.counters.map(counter => (
            <TableCounter
              key={counter.id}
              table={table}
              counter={counter}
              offset={(drag?.kind === 'counter' && drag.id === counter.id) || isDragged(counter.stackId) ? offset : null}
              cardLayers={layers.size}
              onKeyDown={event => onCounterKey(event, counter.id)}
              onRaise={() => act({ type: 'changeCounter', counterId: counter.id, by: 1 })}
              onEnlarge={() => setEnlarged(counter.id)}
            />
          ))}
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
            const stack = stackById(table, stackId);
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
