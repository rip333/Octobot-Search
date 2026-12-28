import { isLandscapeType } from '@/utils/cardImage';
import { IDENTITY_TYPES, MAIN_SCHEME, VILLAIN_TYPES } from '@/utils/cardVocabulary';

/**
 * The play area's whole state and every way it can change.
 *
 * Everything on the table is a stack; a single card is a stack of one. All
 * changes go through `applyAction`, which never loses or duplicates a card:
 * only `import` and `clear` change which cards exist.
 */
export const MAX_HANDS = 5;
/** Card size in table units, in the shape of the card images (715 by 1035), so none is trimmed. The stylesheet takes it from here. */
export const CARD_WIDTH = 126;
export const CARD_HEIGHT = 183;
/** Centers closer than this stack together; farther apart, the cards overlap. */
export const STACK_DISTANCE = 42;
/** A status card beside a normal one: as wide, and just under half as tall. */
export const STATUS_HEIGHT = 82;
/** How much of each status card shows above the next: the part with its name. */
const STATUS_STEP = 37;
const COUNTER_SPACING = 50;
/** Wide enough that a landscape scheme clears its neighbours. */
const SLOT_WIDTH = CARD_HEIGHT + 8;
const SLOT_HEIGHT = CARD_HEIGHT + 28;

export type Owner = number | 'encounter';
export type Rotation = 0 | 90 | 180 | 270;
export type Role = 'deck' | 'discard';

export interface CardSide {
  name: string;
  type: string;
  image: string | null;
  /** In table units, only for a side that is not the size of an ordinary card. */
  size?: { width: number; height: number };
}
/** `back` is set only for a two-sided card, and `open` only for one that also opens like a book. */
export interface CardFace { front: CardSide; back?: CardSide; open?: CardSide }
/** Which side of a card that opens is showing. */
export type Form = keyof CardFace;

export interface CardInstance {
  id: string;
  code: string;
  faceUp: boolean;
  owner: Owner;
  /** Opened out. Only the top card of a pile that is no deck or discard pile can be. */
  open?: boolean;
}

export interface Stack {
  id: string;
  /** Center of the stack. */
  x: number;
  y: number;
  rotation: Rotation;
  /** Bottom first; the last card is on top. */
  cards: CardInstance[];
  /** Marks an owner's draw deck or discard pile. */
  role?: { kind: Role; owner: Owner };
}

export interface Counter {
  id: string;
  label: string;
  /** `null` is a token without a number, such as Stunned or Acceleration. */
  value: number | null;
  /** Center; relative to the stack's center while attached. */
  x: number;
  y: number;
  stackId?: string;
}

export interface Table {
  version: 1;
  nextId: number;
  faces: Record<string, CardFace>;
  /** Draw order: later stacks appear on top. */
  stacks: Stack[];
  counters: Counter[];
  hands: CardInstance[][];
  activeHand: number;
  /** Cards out of the game until someone pulls them back; the last one went in last. Not a discard pile: nothing reshuffles it. */
  trash: CardInstance[];
}

export const EMPTY_TABLE: Table = {
  version: 1, nextId: 1, faces: {}, stacks: [], counters: [], hands: [[]], activeHand: 0, trash: [],
};

/** One group of imported cards, listed top card first. */
export interface ImportPile {
  side: 'player' | 'encounter';
  cards: Array<{ code: string; faceUp: boolean }>;
  /** Becomes its owner's draw deck if that owner has none yet. */
  deck?: boolean;
}
export interface ImportPayload { faces: Record<string, CardFace>; piles: ImportPile[] }

export type Destination =
  | { kind: 'hand'; hand: number; index?: number }
  | { kind: 'stack'; stackId: string; place: 'top' | 'bottom' }
  | { kind: 'table'; x: number; y: number; faceUp?: boolean; rotation?: Rotation }
  | { kind: 'discard' }
  | { kind: 'trash' };

export type Action =
  | { type: 'import'; payload: ImportPayload; x: number; y: number }
  | { type: 'drop'; stackIds: string[]; dx: number; dy: number }
  | { type: 'takeTop'; stackId: string }
  | { type: 'moveCards'; cardIds: string[]; to: Destination }
  | { type: 'rotate'; stackIds: string[]; by: 90 | -90 }
  | { type: 'flip'; stackIds: string[] }
  /** Turns the top card to one of its forms. */
  | { type: 'showForm'; stackId: string; form: Form }
  | { type: 'shuffle'; stackId: string; seed: number }
  | { type: 'gather'; stackIds: string[] }
  | { type: 'spread'; stackId: string }
  | { type: 'reshuffle'; owner: Owner; seed: number }
  | { type: 'setOwner'; stackIds: string[]; owner: Owner }
  | { type: 'clear' }
  | { type: 'addHand' }
  | { type: 'removeHand' }
  /** `x` and `y` are on the table. The counter joins the card there, or `stackId` when given. */
  | { type: 'addCounter'; label: string; value: number | null; x: number; y: number; stackId?: string }
  | { type: 'changeCounter'; counterId: string; by: number }
  | { type: 'moveCounter'; counterId: string; x: number; y: number }
  | { type: 'removeCounter'; counterId: string };

export const turned = (rotation: Rotation, by: 90 | -90): Rotation => ((rotation + by + 360) % 360) as Rotation;

export const topCard = (stack: Stack): CardInstance => stack.cards[stack.cards.length - 1];

/** A pile's card IDs in the order they would be drawn. */
export const topFirst = (stack: Stack): string[] => [...stack.cards].reverse().map(card => card.id);

export const stackById = (table: Table, id: string | undefined): Stack | undefined =>
  table.stacks.find(stack => stack.id === id);

/** Cards on the table and in hands: everything still in the game. */
export const cardsInPlay = (table: Table): CardInstance[] => [...table.stacks.flatMap(stack => stack.cards), ...table.hands.flat()];

/** Every card that exists, the trash included. */
export const allCards = (table: Table): CardInstance[] => [...cardsInPlay(table), ...table.trash];

/** The ID the next stack, card or counter will get. */
export const nextStackId = (table: Table): string => `s${table.nextId}`;

/** Whether a drag takes the top card off this stack. The last card of a deck or discard pile leaves as a plain card, not as the deck. */
export const canTakeTop = (stack: Stack): boolean => stack.cards.length > 1 || stack.role !== undefined;

/** Adds a stack under the next ID. */
const withNewStack = (table: Table, stack: Omit<Stack, 'id'>): Table => ({
  ...table,
  nextId: table.nextId + 1,
  stacks: [...table.stacks, { id: nextStackId(table), ...stack }],
});

export const findPile = (table: Table, owner: Owner, kind: Role): Stack | undefined =>
  table.stacks.find(stack => stack.role?.kind === kind && stack.role.owner === owner);

/** The side showing, or `null` for an ordinary card back. */
export const visibleSide = (table: Table, card: CardInstance): CardSide | null => {
  const face = table.faces[card.code];
  if (card.open && face.open) return face.open;
  return card.faceUp ? face.front : face.back ?? null;
};

/** The forms of a card that opens, in the order a flip goes through them. */
const FORMS: Form[] = ['back', 'front', 'open'];
export const formOf = ({ open, faceUp }: CardInstance): Form => (open ? 'open' : faceUp ? 'front' : 'back');
const inForm = ({ id, code, owner }: CardInstance, form: Form): CardInstance =>
  ({ id, code, owner, faceUp: form !== 'back', ...(form === 'open' ? { open: true } : {}) });
/** A card closes as soon as it is moved onto or into anything. */
const closed = (card: CardInstance): CardInstance => (card.open ? inForm(card, 'front') : card);

/** Whether the top card of a stack can change between three forms where it lies. */
export const canChangeForm = (table: Table, stack: Stack): boolean =>
  !stack.role && table.faces[topCard(stack).code].open !== undefined;

export type CardBack = 'player' | 'encounter' | 'villain';

const VILLAIN_BACK_TYPES = new Set([...VILLAIN_TYPES, MAIN_SCHEME]);
const ENCOUNTER_TYPES = new Set(['Minion', 'Treachery', 'Attachment', 'Environment', 'Side Scheme', 'Obligation']);
const PLAYER_TYPES = new Set([...IDENTITY_TYPES, 'Ally', 'Event', 'Support', 'Upgrade', 'Resource', 'Player Side Scheme']);

/** The printed back, from the card's type, so it stays the same whoever the card belongs to. */
export const cardBack = (table: Table, card: CardInstance): CardBack => {
  const { type } = table.faces[card.code].front;
  if (VILLAIN_BACK_TYPES.has(type)) return 'villain';
  if (ENCOUNTER_TYPES.has(type) || type.startsWith('Evidence')) return 'encounter';
  if (PLAYER_TYPES.has(type)) return 'player';
  // A type only a community set uses.
  return card.owner === 'encounter' ? 'encounter' : 'player';
};

/** Whether the card showing on a stack is printed sideways, as schemes are. */
const showsLandscape = (table: Table, stack: Stack): boolean => {
  const side = visibleSide(table, topCard(stack));
  return side !== null && isLandscapeType(side.type);
};

/**
 * Whether a stack is wider than tall before any turn. A scheme is, and so is a
 * pile of nothing but schemes, such as the main scheme deck. Decks, discard
 * piles and mixed piles stay upright whatever card lands on top.
 */
export const isLandscapeStack = (table: Table, stack: Stack): boolean => showsLandscape(table, stack)
  && !stack.role && stack.cards.every(card => isLandscapeType(table.faces[card.code].front.type));

/** Whether a scheme shows on an upright pile, so its art is turned to fit. */
export const isArtTurned = (table: Table, stack: Stack): boolean => showsLandscape(table, stack) && !isLandscapeStack(table, stack);

/** How a card lies once it leaves a pile: as the pile did, but a scheme from an upright pile lies flat again. */
const rotationOffPile = (table: Table, stack: Stack, card: CardInstance): Rotation =>
  (isLandscapeType(table.faces[card.code].front.type) && !isLandscapeStack(table, stack) ? 0 : stack.rotation);

/** A stack's width and height before any turn. */
export const stackSize = (table: Table, stack: Stack): { width: number; height: number } =>
  visibleSide(table, topCard(stack))?.size
  ?? (isLandscapeStack(table, stack) ? { width: CARD_HEIGHT, height: CARD_WIDTH } : { width: CARD_WIDTH, height: CARD_HEIGHT });

/** Half a stack's width and height as it lies. */
export const halfSize = (table: Table, stack: Stack): { x: number; y: number } => {
  const { width, height } = stackSize(table, stack);
  return stack.rotation % 180 === 0 ? { x: width / 2, y: height / 2 } : { x: height / 2, y: width / 2 };
};

/**
 * The center of a counter on the table. Status cards hang below the card they
 * are on, fanned so each name shows and nothing on the card is hidden. That is
 * worked out here and not stored, so it follows every turn and removal.
 */
export const counterPosition = (table: Table, counter: Counter): { x: number; y: number } => {
  const stack = counter.stackId ? stackById(table, counter.stackId) : undefined;
  if (stack && counterKind(counter) === 'status') {
    const place = table.counters.filter(other => other.stackId === stack.id && counterKind(other) === 'status').indexOf(counter);
    return { x: stack.x, y: stack.y + halfSize(table, stack).y + STATUS_HEIGHT / 2 + place * STATUS_STEP };
  }
  return stack ? { x: stack.x + counter.x, y: stack.y + counter.y } : { x: counter.x, y: counter.y };
};

/** The three numbered types, by label. Any other numbered counter is an all-purpose one with its own name. */
export const COUNTER_TYPES = ['Damage', 'Threat', 'All purpose'] as const;
/** Always +1, so it has no number to change: more of them means more acceleration. */
export const ACCELERATION = 'Acceleration';
export const STATUS_CARDS = ['Stunned', 'Confused', 'Tough'] as const;
/** Counts like the others, but its number can also be typed, as health starts high. */
export const HEALTH = 'Health';
/** There is one in the game, so adding it again moves it. */
export const FIRST_PLAYER = 'First player';
export type CounterKind = 'damage' | 'threat' | 'health' | 'general' | 'acceleration' | 'first' | 'status';

/** What a new counter starts at: `null` for those without a number. */
export const startingValue = (label: string): number | null => {
  if (label === HEALTH) return 10;
  return label === ACCELERATION || label === FIRST_PLAYER || (STATUS_CARDS as readonly string[]).includes(label) ? null : 1;
};

/** Read from the label, so tables saved before there were three types need no conversion. */
export const counterKind = ({ label, value }: Pick<Counter, 'label' | 'value'>): CounterKind => {
  if (value === null && label === ACCELERATION) return 'acceleration';
  if (value === null && label === FIRST_PLAYER) return 'first';
  if (value === null && startingValue(label) === null) return 'status';
  const name = label.toLowerCase();
  return name === 'damage' || name === 'threat' || name === 'health' ? name : 'general';
};

/** The first place at or below a point where a new counter covers no other. */
export const openCounterSpot = (table: Table, x: number, y: number): { x: number; y: number } => {
  const taken = table.counters.map(counter => counterPosition(table, counter));
  let spot = { x, y };
  while (taken.some(other => Math.hypot(other.x - spot.x, other.y - spot.y) < COUNTER_SPACING)) {
    spot = { x, y: spot.y + COUNTER_SPACING };
  }
  return spot;
};

/**
 * Where a counter put down at a point belongs: on the top card there, or loose
 * on the table. A status card also joins the card it was put just below.
 */
const landingPlace = (table: Table, kind: CounterKind, x: number, y: number): Pick<Counter, 'x' | 'y' | 'stackId'> => {
  const under = (below: number) => [...table.stacks].reverse().find(candidate => {
    const half = halfSize(table, candidate);
    return Math.abs(x - candidate.x) < half.x && y > candidate.y - half.y && y < candidate.y + half.y + below;
  });
  const stack = under(0) ?? (kind === 'status' ? under(STATUS_HEIGHT) : undefined);
  return stack ? { stackId: stack.id, x: x - stack.x, y: y - stack.y } : { x, y };
};

/** The nearest grid slot to a point that no stack occupies. */
export const freeSpot = (stacks: Stack[], x: number, y: number): { x: number; y: number } => {
  let best = { x, y };
  let bestDistance = Infinity;
  for (let row = -8; row <= 8; row += 1) {
    for (let column = -12; column <= 12; column += 1) {
      const spot = { x: x + column * SLOT_WIDTH, y: y + row * SLOT_HEIGHT };
      const occupied = stacks.some(stack =>
        Math.abs(stack.x - spot.x) < SLOT_WIDTH - 1 && Math.abs(stack.y - spot.y) < SLOT_HEIGHT - 1);
      // Ties favour the right and below, so an import lays out predictably.
      const distance = Math.hypot(column + (column < 0 ? -0.2 : 0), (row + (row < 0 ? -0.1 : 0)) * 3);
      if (distance < bestDistance && !occupied) {
        best = spot;
        bestDistance = distance;
      }
    }
  }
  return best;
};

/** Small seeded generator (mulberry32), so a shuffle can be replayed exactly. */
const shuffled = <T>(items: T[], seed: number): T[] => {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
};

/** Closes every card in a stack that cannot lie open there. */
const closeCovered = (stack: Stack): Stack => {
  const mayBeOpen = (card: CardInstance) => !stack.role && card === topCard(stack);
  return stack.cards.some(card => card.open && !mayBeOpen(card))
    ? { ...stack, cards: stack.cards.map(card => (mayBeOpen(card) ? card : closed(card))) } : stack;
};

/** Removes emptied stacks; counters that sat on them stay where they were. */
const settle = (before: Table, after: Table): Table => {
  const stacks = after.stacks.filter(stack => stack.cards.length > 0).map(closeCovered);
  const present = new Set(stacks.map(stack => stack.id));
  const counters = after.counters.map(counter => {
    if (!counter.stackId || present.has(counter.stackId)) return counter;
    return { id: counter.id, label: counter.label, value: counter.value, ...counterPosition(before, counter) };
  });
  return { ...after, stacks, counters };
};

const updateStacks = (table: Table, ids: string[], change: (stack: Stack) => Stack): Table =>
  ({ ...table, stacks: table.stacks.map(stack => (ids.includes(stack.id) ? change(stack) : stack)) });

const toFront = (table: Table, ids: string[]): Table => ({
  ...table,
  stacks: [...table.stacks.filter(({ id }) => !ids.includes(id)), ...table.stacks.filter(({ id }) => ids.includes(id))],
});

/** Puts `movingIds` on top of `targetId`, carrying their counters along. */
const mergeInto = (table: Table, targetId: string, movingIds: string[]): Table => {
  const target = stackById(table, targetId);
  const moving = table.stacks.filter(({ id }) => movingIds.includes(id) && id !== targetId);
  if (!target || moving.length === 0) return table;

  // A pile keeps the turn it was given. A turned card does not pass its own turn to a deck or a new pile.
  const pile = [target, ...moving].find(stack => stack.role) ?? [target, ...moving].find(stack => stack.cards.length > 1);
  const merged: Stack = {
    ...target,
    rotation: pile?.rotation ?? 0,
    cards: [...target.cards, ...moving.flatMap(stack => stack.cards)].map(closed),
    role: target.role ?? moving.find(stack => stack.role)?.role,
  };
  const movedIds = new Set(moving.map(({ id }) => id));
  return {
    ...table,
    stacks: table.stacks.filter(({ id }) => !movedIds.has(id)).map(stack => (stack.id === targetId ? merged : stack)),
    counters: table.counters.map(counter =>
      (counter.stackId && movedIds.has(counter.stackId) ? { ...counter, stackId: targetId } : counter)),
  };
};

const importPiles = (table: Table, { faces, piles }: ImportPayload, x: number, y: number): Table => {
  let { nextId } = table;
  const stacks = [...table.stacks];

  for (const pile of piles) {
    if (pile.cards.length === 0) continue;
    const owner: Owner = pile.side === 'encounter' ? 'encounter' : table.activeHand;
    const hasDeck = stacks.some(stack => stack.role?.kind === 'deck' && stack.role.owner === owner);
    const cards = pile.cards.map(card => ({ ...card, id: `c${nextId++}`, owner })).reverse();
    stacks.push({
      id: `s${nextId++}`,
      // Encounter cards gather above the player's, as they would on a real table.
      ...freeSpot(stacks, x, y + (owner === 'encounter' ? -SLOT_HEIGHT : SLOT_HEIGHT)),
      rotation: 0,
      cards,
      ...(pile.deck && !hasDeck ? { role: { kind: 'deck' as const, owner } } : {}),
    });
  }

  return { ...table, nextId, stacks, faces: { ...table.faces, ...faces } };
};

/** Sends each card to its own owner's pile, starting one beside the deck if needed. */
const discardCards = (table: Table, cards: CardInstance[]): Table => {
  let next = table;
  for (const card of cards) {
    const shown = { ...card, faceUp: true };
    const pile = findPile(next, card.owner, 'discard');
    if (pile) {
      next = updateStacks(next, [pile.id], stack => ({ ...stack, cards: [...stack.cards, shown] }));
      continue;
    }
    const deck = findPile(next, card.owner, 'deck');
    const spot = freeSpot(next.stacks, deck ? deck.x + SLOT_WIDTH : 0, deck ? deck.y : 0);
    next = withNewStack(next, { ...spot, rotation: 0, cards: [shown], role: { kind: 'discard', owner: card.owner } });
  }
  return next;
};

/** Takes cards from wherever they are, then puts them in one place, in the order given. */
const moveCards = (table: Table, cardIds: string[], to: Destination): Table => {
  if (to.kind === 'hand' && !table.hands[to.hand]) return table;
  if (to.kind === 'stack' && !stackById(table, to.stackId)) return table;

  const all = new Map(allCards(table).map(card => [card.id, card]));
  const moving = Array.from(new Set(cardIds)).flatMap(id => all.get(id) ?? []).map(closed);
  if (moving.length === 0) return table;

  const movingIds = new Set(moving.map(({ id }) => id));
  const stays = (card: CardInstance) => !movingIds.has(card.id);
  const without: Table = {
    ...table,
    stacks: table.stacks.map(stack => (stack.cards.every(stays) ? stack : { ...stack, cards: stack.cards.filter(stays) })),
    hands: table.hands.map(hand => (hand.every(stays) ? hand : hand.filter(stays))),
    trash: table.trash.filter(stays),
  };

  switch (to.kind) {
    case 'hand': {
      const index = to.index ?? without.hands[to.hand].length;
      const added = moving.map(card => ({ ...card, faceUp: true }));
      return {
        ...without,
        hands: without.hands.map((cards, hand) =>
          (hand === to.hand ? [...cards.slice(0, index), ...added, ...cards.slice(index)] : cards)),
      };
    }
    case 'stack': {
      const target = stackById(table, to.stackId) as Stack;
      const { faceUp } = topCard(target);
      const added = moving.map(card => ({ ...card, faceUp }));
      // The first card named ends up nearest the chosen end.
      return updateStacks(without, [to.stackId], stack => ({
        ...stack,
        cards: to.place === 'top' ? [...stack.cards, ...added.reverse()] : [...added, ...stack.cards],
      }));
    }
    case 'table': {
      const { faceUp } = to;
      const cards = faceUp === undefined ? moving : moving.map(card => ({ ...card, faceUp }));
      return withNewStack(without, { x: to.x, y: to.y, rotation: to.rotation ?? 0, cards: cards.reverse() });
    }
    case 'discard':
      return discardCards(without, moving);
    case 'trash': {
      // What lay on a card that is out of the game goes with it. A pile that still has cards keeps its counters.
      const emptied = new Set(without.stacks.filter(stack => stack.cards.length === 0).map(stack => stack.id));
      return {
        ...without,
        counters: without.counters.filter(({ stackId }) => !stackId || !emptied.has(stackId)),
        trash: [...without.trash, ...moving.reverse()],
      };
    }
  }
};

/** The pile an action shuffles, for showing it, or `null`. A single card has no order to change. */
export const shuffledPile = (table: Table, action: Action): string | null => {
  if (action.type === 'shuffle') return (stackById(table, action.stackId)?.cards.length ?? 0) > 1 ? action.stackId : null;
  if (action.type !== 'reshuffle') return null;
  const discard = findPile(table, action.owner, 'discard');
  // Without a deck, the discard pile itself becomes the deck.
  return discard ? (findPile(table, action.owner, 'deck') ?? discard).id : null;
};

const reduce = (table: Table, action: Action): Table => {
  switch (action.type) {
    case 'import':
      return importPiles(table, action.payload, action.x, action.y);

    case 'drop': {
      const moved = toFront(updateStacks(table, action.stackIds, stack =>
        ({ ...stack, x: stack.x + action.dx, y: stack.y + action.dy })), action.stackIds);
      const dropped = stackById(moved, action.stackIds[0]);
      if (!dropped || action.stackIds.length !== 1) return moved;

      const distance = (stack: Stack) => Math.hypot(stack.x - dropped.x, stack.y - dropped.y);
      const target = moved.stacks
        .filter(stack => stack !== dropped && distance(stack) < STACK_DISTANCE)
        .sort((a, b) => distance(a) - distance(b))[0];
      return target ? mergeInto(moved, target.id, [dropped.id]) : moved;
    }

    case 'takeTop': {
      const stack = stackById(table, action.stackId);
      if (!stack || !canTakeTop(stack)) return table;
      const id = nextStackId(table);
      const taken = withNewStack(updateStacks(table, [stack.id], () => ({ ...stack, cards: stack.cards.slice(0, -1) })),
        { x: stack.x, y: stack.y, rotation: rotationOffPile(table, stack, topCard(stack)), cards: [topCard(stack)] });
      return {
        ...taken,
        // Counters on a plain pile belong to its top card, as when spreading; on a deck, to the deck.
        counters: stack.role ? table.counters
          : table.counters.map(counter => (counter.stackId === stack.id ? { ...counter, stackId: id } : counter)),
      };
    }

    case 'moveCards':
      return moveCards(table, action.cardIds, action.to);

    case 'rotate':
      return updateStacks(table, action.stackIds, stack =>
        ({ ...stack, rotation: turned(stack.rotation, action.by) }));

    case 'flip': {
      const flipped = updateStacks(table, action.stackIds, stack => {
        if (stack.cards.length === 1 && canChangeForm(table, stack)) {
          const next = FORMS[(FORMS.indexOf(formOf(stack.cards[0])) + 1) % FORMS.length];
          return { ...stack, cards: [inForm(stack.cards[0], next)] };
        }
        // Turning a pile over also reverses it, as with real cards.
        return { ...stack, cards: stack.cards.map(card => ({ ...closed(card), faceUp: !card.faceUp })).reverse() };
      });
      // An opened card is twice as large, so it goes above its neighbours.
      const opened = flipped.stacks.filter(stack => action.stackIds.includes(stack.id) && topCard(stack).open).map(({ id }) => id);
      return opened.length > 0 ? toFront(flipped, opened) : flipped;
    }

    case 'showForm': {
      const stack = stackById(table, action.stackId);
      if (!stack || !canChangeForm(table, stack) || formOf(topCard(stack)) === action.form) return table;
      return toFront(updateStacks(table, [stack.id], () =>
        ({ ...stack, cards: [...stack.cards.slice(0, -1), inForm(topCard(stack), action.form)] })), [stack.id]);
    }

    case 'shuffle':
      return updateStacks(table, [action.stackId], stack => ({ ...stack, cards: shuffled(stack.cards, action.seed) }));

    case 'gather': {
      const [first, ...rest] = table.stacks.filter(({ id }) => action.stackIds.includes(id)).map(({ id }) => id);
      return first ? mergeInto(table, first, rest) : table;
    }

    case 'spread': {
      const stack = stackById(table, action.stackId);
      if (!stack || stack.cards.length < 2) return table;
      // The top card keeps the stack's place and counters.
      let next = updateStacks(table, [stack.id], () =>
        ({ ...stack, rotation: rotationOffPile(table, stack, topCard(stack)), cards: [topCard(stack)], role: undefined }));
      for (const card of stack.cards.slice(0, -1).reverse()) {
        next = withNewStack(next, { ...freeSpot(next.stacks, stack.x, stack.y), rotation: rotationOffPile(table, stack, card), cards: [card] });
      }
      return next;
    }

    case 'reshuffle': {
      const pile = findPile(table, action.owner, 'discard');
      if (!pile) return table;
      const cards = shuffled(pile.cards.map(card => ({ ...card, faceUp: false })), action.seed);
      const deck = findPile(table, action.owner, 'deck');
      if (!deck) {
        return updateStacks(table, [pile.id], stack => ({ ...stack, cards, role: { kind: 'deck', owner: action.owner } }));
      }
      // Reshuffled cards go under whatever is left in the deck.
      const added = updateStacks(table, [deck.id], stack => ({ ...stack, cards: [...cards, ...stack.cards] }));
      return updateStacks(added, [pile.id], stack => ({ ...stack, cards: [] }));
    }

    case 'setOwner':
      return updateStacks(table, action.stackIds, stack => ({
        ...stack, role: undefined, cards: stack.cards.map(card => ({ ...card, owner: action.owner })),
      }));

    case 'clear':
      return EMPTY_TABLE;

    case 'addHand':
      return table.hands.length < MAX_HANDS ? { ...table, hands: [...table.hands, []] } : table;

    case 'removeHand':
      return canRemoveHand(table) ? {
        ...table,
        hands: table.hands.slice(0, -1),
        // Its trashed cards need an owner who is still there when they come back.
        trash: table.trash.map(card => (card.owner === table.hands.length - 1 ? { ...card, owner: 0 } : card)),
      } : table;

    case 'addCounter': {
      const { label, value, x, y, stackId } = action;
      const onto = stackById(table, stackId);
      const place = onto ? { stackId, x: x - onto.x, y: y - onto.y } : landingPlace(table, counterKind({ label, value }), x, y);
      const counter: Counter = { id: `k${table.nextId}`, label, value, ...place };
      const others = counterKind(counter) === 'first' ? table.counters.filter(other => counterKind(other) !== 'first') : table.counters;
      return { ...table, nextId: table.nextId + 1, counters: [...others, counter] };
    }

    case 'changeCounter':
      return {
        ...table,
        counters: table.counters.map(counter =>
          (counter.id === action.counterId && counter.value !== null
            ? { ...counter, value: Math.max(0, Math.min(999, counter.value + action.by)) }
            : counter)),
      };

    case 'moveCounter': {
      const { counterId, x, y } = action;
      const moved = table.counters.find(({ id }) => id === counterId);
      if (!moved) return table;
      const place = landingPlace(table, counterKind(moved), x, y);
      return {
        ...table,
        counters: table.counters.map(counter =>
          (counter.id === counterId ? { id: counter.id, label: counter.label, value: counter.value, ...place } : counter)),
      };
    }

    case 'removeCounter':
      return { ...table, counters: table.counters.filter(({ id }) => id !== action.counterId) };
  }
};

/** Only the last hand can go, and only once it holds and owns nothing. */
export const canRemoveHand = (table: Table): boolean => {
  const last = table.hands.length - 1;
  return last > 0 && table.hands[last].length === 0 && !cardsInPlay(table).some(card => card.owner === last);
};

export const applyAction = (table: Table, action: Action): Table => {
  const next = reduce(table, action);
  if (next === table) return table;
  return settle(table, { ...next, activeHand: Math.min(next.activeHand, next.hands.length - 1) });
};

/* ---------- Undo ---------- */

const MAX_UNDO = 100;

export interface History { past: Table[]; present: Table; future: Table[] }

export type HistoryAction =
  /** `sameStep` joins the previous action, so one drag is one undo. */
  | { type: 'do'; action: Action; sameStep?: boolean }
  | { type: 'switchHand'; hand: number }
  | { type: 'undo' }
  | { type: 'redo' };

export const startHistory = (present: Table = EMPTY_TABLE): History => ({ past: [], present, future: [] });

/** Undo never changes which hand you are looking at. */
const keepHand = (table: Table, from: Table): Table =>
  ({ ...table, activeHand: Math.min(from.activeHand, table.hands.length - 1) });

export const historyReducer = (history: History, event: HistoryAction): History => {
  const { past, present, future } = history;
  switch (event.type) {
    case 'do': {
      const next = applyAction(present, event.action);
      if (next === present) return history;
      return { past: event.sameStep ? past : [...past, present].slice(-MAX_UNDO), present: next, future: [] };
    }
    case 'switchHand':
      return present.hands[event.hand] ? { ...history, present: { ...present, activeHand: event.hand } } : history;
    case 'undo':
      return past.length === 0 ? history : {
        past: past.slice(0, -1), present: keepHand(past[past.length - 1], present), future: [present, ...future],
      };
    case 'redo':
      return future.length === 0 ? history : {
        past: [...past, present], present: keepHand(future[0], present), future: future.slice(1),
      };
  }
};

/* ---------- Reading a saved table ---------- */

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isPosition = (value: Fields) => Number.isFinite(value.x) && Number.isFinite(value.y);
const isOwner = (value: unknown) => value === 'encounter'
  || (Number.isInteger(value) && (value as number) >= 0 && (value as number) < MAX_HANDS);

/** Only art addresses this site itself produces. */
const isImage = (value: unknown) => value === null
  || (isText(value) && /^(\/api\/card-images\/v1\/|https:\/\/(mc4db|db)\.merlindumesnil\.net\/)/.test(value));
const isLength = (value: unknown) => Number.isFinite(value) && (value as number) > 0 && (value as number) <= 4 * CARD_HEIGHT;
const isSize = (value: unknown) => value === undefined || (isObject(value) && isLength(value.width) && isLength(value.height));
const isSide = (value: unknown) => isObject(value) && isText(value.name) && isText(value.type) && isImage(value.image) && isSize(value.size);
const isFace = (face: unknown) => isObject(face) && isSide(face.front)
  && (face.back === undefined || isSide(face.back)) && (face.open === undefined || isSide(face.open));
const isRole = (role: unknown) => role === undefined
  || (isObject(role) && (role.kind === 'deck' || role.kind === 'discard') && isOwner(role.owner));

/** Reads a table the browser stored, or `null` when it cannot be trusted. One saved before there was a trash has an empty one. */
export const parseTable = (value: unknown): Table | null => {
  if (!isObject(value) || value.version !== 1) return null;
  const { faces, stacks, counters, hands, nextId, activeHand, trash = [] } = value;
  if (!isObject(faces) || !Object.values(faces).every(isFace)) return null;
  if (!Array.isArray(stacks) || !Array.isArray(counters) || !Array.isArray(hands) || !hands.every(Array.isArray)) return null;
  if (!Array.isArray(trash)) return null;
  if (hands.length < 1 || hands.length > MAX_HANDS || !Number.isInteger(nextId)) return null;
  if (!Number.isInteger(activeHand) || !hands[activeHand as number]) return null;

  const isCard = (card: unknown) => isObject(card) && isText(card.id) && typeof card.faceUp === 'boolean'
    && (card.open === undefined || typeof card.open === 'boolean')
    && isOwner(card.owner) && isText(card.code) && Object.hasOwn(faces, card.code);
  const isStack = (stack: unknown) => isObject(stack) && isText(stack.id) && isPosition(stack) && isRole(stack.role)
    && [0, 90, 180, 270].includes(stack.rotation as number)
    && Array.isArray(stack.cards) && stack.cards.length > 0 && stack.cards.every(isCard);
  const isCounter = (counter: unknown) => isObject(counter) && isText(counter.id) && isText(counter.label)
    && isPosition(counter) && (counter.value === null || Number.isFinite(counter.value))
    && (counter.stackId === undefined || isText(counter.stackId));
  if (!stacks.every(isStack) || !counters.every(isCounter) || ![...hands.flat(), ...trash].every(isCard)) return null;

  const table = { ...value, trash } as unknown as Table;
  const ids = [...allCards(table), ...table.stacks, ...table.counters].map(({ id }) => id);
  if (new Set(ids).size !== ids.length) return null;
  // Cards, stacks and counters share one counter for new IDs. One behind an ID in use would hand it out twice.
  const issued = ids.map(id => Number(/^[a-z](\d+)$/.exec(id)?.[1] ?? 0));
  return { ...table, nextId: Math.max(table.nextId, ...issued.map(number => number + 1)) };
};
