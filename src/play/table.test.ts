import { describe, expect, it } from 'vitest';
import {
  Action, EMPTY_TABLE, HistoryAction, MAX_HANDS, Owner, Table, applyAction, canRemoveHand, cardBack, counterKind, counterPosition,
  findPile, halfSize, historyReducer, isArtTurned, isLandscapeStack, openCounterSpot, parseTable, shuffledPile, stackSize, startHistory, startingValue, topCard, visibleSide,
} from './table';

const side = (name: string, type = 'Event') => ({ name, type, image: null });
const faces = {
  a: { front: side('A') }, b: { front: side('B') }, c: { front: side('C') }, d: { front: side('D') },
  hero: { front: side('Hero', 'Hero'), back: side('Alter', 'Alter-Ego') },
};
const deckOf = (pileSide: 'player' | 'encounter', codes: string[], faceUp = false): Action => ({
  type: 'import', x: 0, y: 0,
  payload: { faces, piles: [{ side: pileSide, deck: true, cards: codes.map(code => ({ code, faceUp })) }] },
});
const run = (actions: Action[], from: Table = EMPTY_TABLE) => actions.reduce(applyAction, from);
const codes = (table: Table, index = 0) => table.stacks[index].cards.map(card => card.code).join('');
const allCards = (table: Table) => [...table.stacks.flatMap(stack => stack.cards), ...table.hands.flat(), ...table.trash];
const draw = (table: Table, count: number, hand = table.activeHand): Action => ({
  type: 'moveCards', to: { kind: 'hand', hand },
  cardIds: [...findPile(table, hand, 'deck')!.cards].reverse().slice(0, count).map(card => card.id),
});

describe('stacks', () => {
  it('imports a pile with the first card on top', () => {
    const table = run([deckOf('player', ['a', 'b', 'c'])]);
    expect(codes(table)).toBe('cba');
    expect(table.stacks[0].role).toEqual({ kind: 'deck', owner: 0 });
  });

  it('never places an import on top of an existing stack', () => {
    const table = run([deckOf('player', ['a', 'b']), deckOf('encounter', ['c', 'd']), deckOf('player', ['a'])]);
    expect(new Set(table.stacks.map(({ x, y }) => `${x},${y}`)).size).toBe(3);
  });

  it('stacks a card dropped on the middle of another, and overlaps one dropped near the edge', () => {
    const start = run([deckOf('player', ['a'], true), deckOf('encounter', ['b'], true)]);
    const [first, second] = start.stacks;
    const onto = applyAction(start, { type: 'drop', stackIds: [second.id], dx: first.x - second.x + 10, dy: first.y - second.y });
    expect(onto.stacks.length).toBe(1);
    expect(codes(onto)).toBe('ab');
    const beside = applyAction(start, { type: 'drop', stackIds: [second.id], dx: first.x - second.x + 60, dy: first.y - second.y });
    expect(beside.stacks.length).toBe(2);
  });

  it('reverses and turns every card when a stack is flipped', () => {
    const table = run([deckOf('player', ['a', 'b', 'c'])]);
    const flipped = applyAction(table, { type: 'flip', stackIds: [table.stacks[0].id] });
    expect(codes(flipped)).toBe('abc');
    expect(flipped.stacks[0].cards.every(card => card.faceUp)).toBe(true);
  });

  it('shows the real reverse of a two-sided card and a plain back otherwise', () => {
    const card = (code: string, faceUp: boolean) => ({ id: 'x', code, faceUp, owner: 0 as Owner });
    const table = { ...EMPTY_TABLE, faces };
    expect(visibleSide(table, card('hero', false))?.name).toBe('Alter');
    expect(visibleSide(table, card('a', false))).toBeNull();
  });

  it('takes the top card off a pile, and the last one leaves without being the deck', () => {
    let table = run([deckOf('player', ['a', 'b'])]);
    const take = () => { table = applyAction(table, { type: 'takeTop', stackId: findPile(table, 0, 'deck')!.id }); };
    take();
    expect(table.stacks.map(({ cards, role }) => [cards.map(card => card.code).join(''), role?.kind])).toEqual([['b', 'deck'], ['a', undefined]]);
    take();
    expect(table.stacks.map(({ cards, role }) => [cards.map(card => card.code).join(''), role?.kind])).toEqual([['a', undefined], ['b', undefined]]);
    expect(applyAction(table, { type: 'takeTop', stackId: table.stacks[0].id })).toBe(table);
  });

  it('gives each card the back its type is printed with, whoever owns it', () => {
    const back = (type: string, owner: Owner = 0) =>
      cardBack({ ...EMPTY_TABLE, faces: { x: { front: side('X', type) } } }, { id: 'c1', code: 'x', faceUp: false, owner });
    expect(['Ally', 'Event', 'Hero', 'Player Side Scheme'].map(type => back(type, 'encounter'))).toEqual(Array(4).fill('player'));
    expect(['Minion', 'Treachery', 'Side Scheme', 'Obligation', 'Evidence - Means'].map(type => back(type))).toEqual(Array(5).fill('encounter'));
    expect(['Villain', 'Leader', 'Main Scheme'].map(type => back(type))).toEqual(Array(3).fill('villain'));
    expect([back('Homebrew'), back('Homebrew', 'encounter')]).toEqual(['player', 'encounter']);
  });

  it('turns through four quarter turns', () => {
    let table = run([deckOf('player', ['a'])]);
    const id = table.stacks[0].id;
    table = applyAction(table, { type: 'rotate', stackIds: [id], by: -90 });
    expect(table.stacks[0].rotation).toBe(270);
    expect(applyAction(table, { type: 'rotate', stackIds: [id], by: 90 }).stacks[0].rotation).toBe(0);
  });

  it('names the pile a shuffle happened to, so it can be shown', () => {
    const card = (id: string) => ({ id, code: 'a', faceUp: false, owner: 0 });
    const pile = (id: string, size: number, kind?: 'deck' | 'discard') => ({
      id, x: 0, y: 0, rotation: 0 as const, cards: Array.from({ length: size }, (_, index) => card(`${id}${index}`)),
      ...(kind ? { role: { kind, owner: 0 } } : {}),
    });
    const at = (...stacks: Table['stacks']): Table => ({ ...EMPTY_TABLE, stacks });
    const reshuffle: Action = { type: 'reshuffle', owner: 0, seed: 1 };
    expect(shuffledPile(at(pile('s1', 2)), { type: 'shuffle', stackId: 's1', seed: 1 })).toBe('s1');
    expect(shuffledPile(at(pile('s1', 1)), { type: 'shuffle', stackId: 's1', seed: 1 })).toBeNull();
    expect(shuffledPile(at(pile('s1', 2, 'discard'), pile('s2', 2, 'deck')), reshuffle)).toBe('s2');
    expect(shuffledPile(at(pile('s1', 2, 'discard')), reshuffle)).toBe('s1');
    expect(shuffledPile(at(pile('s2', 2, 'deck')), reshuffle)).toBeNull();
    expect(shuffledPile(at(pile('s1', 2)), { type: 'flip', stackIds: ['s1'] })).toBeNull();
  });

  it('shuffles repeatably from a seed', () => {
    const table = run([deckOf('player', 'abcdabcdabcd'.split(''))]);
    const shuffle: Action = { type: 'shuffle', stackId: table.stacks[0].id, seed: 42 };
    expect(codes(applyAction(table, shuffle))).toBe(codes(applyAction(table, shuffle)));
    expect(codes(applyAction(table, shuffle))).not.toBe(codes(table));
  });

  it('spreads a pile into single cards and gathers them again', () => {
    const table = run([deckOf('encounter', ['a', 'b', 'c', 'd'], true)]);
    const spread = applyAction(table, { type: 'spread', stackId: table.stacks[0].id });
    expect(spread.stacks.map(stack => stack.cards.length)).toEqual([1, 1, 1, 1]);
    const gathered = applyAction(spread, { type: 'gather', stackIds: spread.stacks.map(({ id }) => id) });
    expect(gathered.stacks[0].cards.length).toBe(4);
  });
});

describe('decks and hands', () => {
  it('draws from the top, face up, into the chosen hand', () => {
    const table = run([deckOf('player', ['a', 'b', 'c'])]);
    const drawn = applyAction(table, draw(table, 2));
    expect(drawn.hands[0].map(card => [card.code, card.faceUp])).toEqual([['a', true], ['b', true]]);
    expect(codes(drawn)).toBe('c');
  });

  it('puts cards on the top or bottom, matching the way the deck faces', () => {
    const table = run([deckOf('player', ['a', 'b', 'c'])]);
    const drawn = applyAction(table, draw(table, 2));
    const ids = drawn.hands[0].map(card => card.id);
    const to = (place: 'top' | 'bottom'): Action => ({ type: 'moveCards', cardIds: ids, to: { kind: 'stack', stackId: drawn.stacks[0].id, place } });
    expect(codes(applyAction(drawn, to('top')))).toBe('cba');
    expect(codes(applyAction(drawn, to('bottom')))).toBe('abc');
    expect(topCard(applyAction(drawn, to('top')).stacks[0]).faceUp).toBe(false);
  });

  it('discards to the owner of the card, whichever hand is active', () => {
    let table = run([deckOf('player', ['a', 'b']), { type: 'addHand' }]);
    table = run([deckOf('player', ['c', 'd'])], { ...table, activeHand: 1 });
    table = applyAction(table, { type: 'moveCards', to: { kind: 'hand', hand: 1 }, cardIds: [topCard(findPile(table, 0, 'deck')!).id] });
    table = applyAction(table, { type: 'moveCards', to: { kind: 'discard' }, cardIds: [table.hands[1][0].id, topCard(findPile(table, 1, 'deck')!).id] });
    expect(findPile(table, 0, 'discard')!.cards.map(card => card.code)).toEqual(['a']);
    expect(findPile(table, 1, 'discard')!.cards.map(card => card.code)).toEqual(['c']);
  });

  it('reshuffles a discard pile under the remaining deck, or into a new one', () => {
    const table = run([deckOf('encounter', ['a', 'b', 'c'])]);
    const [c, b, a] = findPile(table, 'encounter', 'deck')!.cards.map(card => card.id);
    const discard = (cardIds: string[]) => applyAction(table, { type: 'moveCards', cardIds, to: { kind: 'discard' } });
    const some = applyAction(discard([a, b]), { type: 'reshuffle', owner: 'encounter', seed: 1 });
    expect(topCard(findPile(some, 'encounter', 'deck')!).id).toBe(c);
    expect(findPile(some, 'encounter', 'discard')).toBeUndefined();
    const all = applyAction(discard([a, b, c]), { type: 'reshuffle', owner: 'encounter', seed: 1 });
    expect(findPile(all, 'encounter', 'deck')!.cards.map(card => card.faceUp)).toEqual([false, false, false]);
  });

  it('allows five hands, and removes only a last hand that owns nothing', () => {
    let table = run(Array.from({ length: 9 }, (): Action => ({ type: 'addHand' })));
    expect(table.hands.length).toBe(MAX_HANDS);
    table = run([deckOf('player', ['a'])], { ...table, activeHand: 4 });
    expect(canRemoveHand(table)).toBe(false);
    table = applyAction(table, { type: 'setOwner', stackIds: [table.stacks[0].id], owner: 0 });
    table = applyAction(table, { type: 'removeHand' });
    expect([table.hands.length, table.activeHand]).toEqual([4, 3]);
  });
});

describe('which way a pile lies', () => {
  const printed = { ...faces, s: { front: side('S', 'Side Scheme') }, m: { front: side('M', 'Main Scheme') } };
  const pile = (cards: string[], { deck = false, faceUp = true } = {}): Action => ({
    type: 'import', x: 0, y: 0, payload: { faces: printed, piles: [{ side: 'encounter', deck, cards: cards.map(code => ({ code, faceUp })) }] },
  });
  const lies = (table: Table, index = 0) =>
    [isLandscapeStack(table, table.stacks[index]), isArtTurned(table, table.stacks[index]), table.stacks[index].rotation];
  const turn = (table: Table, index = 0) => applyAction(table, { type: 'rotate', stackIds: [table.stacks[index].id], by: 90 });
  const gather = (table: Table) => applyAction(table, { type: 'gather', stackIds: table.stacks.map(({ id }) => id) });
  const UPRIGHT = [false, true, 0];

  it('keeps a deck, discard or mixed pile upright when a scheme shows on it', () => {
    expect(lies(run([pile(['s', 'a'], { deck: true })]))).toEqual(UPRIGHT);
    expect(lies(gather(run([pile(['a']), pile(['s'])])))).toEqual(UPRIGHT);
    const scheme = run([pile(['s'])]);
    expect(lies(applyAction(scheme, { type: 'moveCards', cardIds: [scheme.stacks[0].cards[0].id], to: { kind: 'discard' } }))).toEqual(UPRIGHT);
  });

  it('leaves a lone scheme and the main scheme deck landscape', () => {
    expect(lies(run([pile(['s'])]))).toEqual([true, false, 0]);
    expect(lies(run([pile(['m', 'm'])]))).toEqual([true, false, 0]);
  });

  it('does not take a turn from a card that joins it, or that it lands on', () => {
    // A turned card onto a deck, a deck onto a turned card, then two loose cards.
    expect(lies(gather(turn(run([pile(['a', 'b'], { deck: true }), pile(['c'])]), 1)))[2]).toBe(0);
    expect(lies(gather(turn(run([pile(['c']), pile(['a', 'b'], { deck: true })]))))[2]).toBe(0);
    expect(lies(gather(turn(run([pile(['a']), pile(['b'])]))))[2]).toBe(0);
  });

  it('keeps a turn the player gave it as cards come and go', () => {
    const deck = turn(run([pile(['a', 'b'], { deck: true }), pile(['s'])]));
    expect(lies(gather(deck))).toEqual([false, true, 90]);
  });

  it('lays a scheme flat again when it leaves the pile', () => {
    const deck = turn(run([pile(['s', 'a'], { deck: true })]));
    const taken = applyAction(deck, { type: 'takeTop', stackId: deck.stacks[0].id });
    expect(lies(taken, 1)).toEqual([true, false, 0]);
    expect(taken.stacks[0].rotation).toBe(90);
  });
});

describe('counters', () => {
  it('follows the card it is dropped on, and stays put when that card leaves', () => {
    let table = run([deckOf('player', ['a'], true), { type: 'addCounter', label: 'Damage', value: 0, x: 500, y: 500 }]);
    const [counter] = table.counters;
    const [stack] = table.stacks;
    table = applyAction(table, { type: 'moveCounter', counterId: counter.id, x: stack.x + 20, y: stack.y });
    table = applyAction(table, { type: 'drop', stackIds: [stack.id], dx: 300, dy: 0 });
    expect(counterPosition(table, table.counters[0])).toEqual({ x: stack.x + 320, y: stack.y });
    table = applyAction(table, { type: 'moveCards', cardIds: [stack.cards[0].id], to: { kind: 'hand', hand: 0 } });
    expect(table.counters[0]).toMatchObject({ x: stack.x + 320, y: stack.y });
    expect(table.counters[0].stackId).toBeUndefined();
  });

  it('joins the card it is put down on, or a named one, and is loose elsewhere', () => {
    let table = run([deckOf('player', ['a'], true)]);
    const [stack] = table.stacks;
    const add = (x: number, y: number, stackId?: string): Action => ({ type: 'addCounter', label: 'Damage', value: 1, x, y, stackId });
    table = run([add(stack.x + 10, stack.y + 20), add(stack.x + 900, stack.y), add(stack.x, stack.y + 300, stack.id)], table);
    expect(table.counters.map(({ stackId, x, y }) => ({ stackId, x, y }))).toEqual([
      { stackId: stack.id, x: 10, y: 20 },
      { stackId: undefined, x: stack.x + 900, y: stack.y },
      { stackId: stack.id, x: 0, y: 300 },
    ]);
  });

  it('reaches the ends of a card printed sideways, upright or turned', () => {
    const scheme = { ...faces, a: { front: side('A', 'Main Scheme') } };
    const start = applyAction(EMPTY_TABLE, {
      type: 'import', x: 0, y: 0, payload: { faces: scheme, piles: [{ side: 'encounter', cards: [{ code: 'a', faceUp: true }] }] },
    });
    const [{ id, x, y }] = start.stacks;
    const joins = (table: Table, dx: number, dy: number) =>
      applyAction(table, { type: 'addCounter', label: 'Threat', value: 1, x: x + dx, y: y + dy }).counters[0].stackId === id;
    expect([joins(start, 75, 0), joins(start, -75, 0), joins(start, 0, 80)]).toEqual([true, true, false]);
    const turned = applyAction(start, { type: 'rotate', stackIds: [id], by: 90 });
    expect([joins(turned, 75, 0), joins(turned, 0, 80)]).toEqual([false, true]);
    // Its back is an ordinary upright one.
    const hidden = applyAction(start, { type: 'flip', stackIds: [id] });
    expect([joins(hidden, 75, 0), joins(hidden, 0, 80)]).toEqual([false, true]);
  });

  it('leaves a pile with the top card it sits on, but stays with a deck or discard pile', () => {
    const start = run([deckOf('player', ['a'], true), deckOf('encounter', ['b'], true)].map(action =>
      (action.type === 'import' ? { ...action, payload: { ...action.payload, piles: action.payload.piles.map(pile => ({ ...pile, deck: false })) } } : action)));
    const [upgrade, ally] = start.stacks;
    const piled = run([
      { type: 'addCounter', label: 'Damage', value: 2, x: 0, y: 0, stackId: ally.id },
      { type: 'drop', stackIds: [ally.id], dx: upgrade.x - ally.x, dy: upgrade.y - ally.y },
    ], start);
    const taken = applyAction(piled, { type: 'takeTop', stackId: upgrade.id });
    expect(topCard(taken.stacks.at(-1)!).code).toBe('b');
    expect(taken.counters[0].stackId).toBe(taken.stacks.at(-1)!.id);

    const deck = run([deckOf('player', ['a', 'b'])]);
    const marked = applyAction(deck, { type: 'addCounter', label: 'Damage', value: 1, x: 0, y: 0, stackId: deck.stacks[0].id });
    expect(applyAction(marked, { type: 'takeTop', stackId: deck.stacks[0].id }).counters[0].stackId).toBe(deck.stacks[0].id);
  });

  it('hangs status cards below their card, fanned, through turns and removals', () => {
    let table = run([deckOf('player', ['a'], true)]);
    const { id, x, y } = table.stacks[0];
    const put = (label: string, at = { x, y }) => { table = applyAction(table, { type: 'addCounter', label, value: null, ...at }); };
    const places = () => table.counters.map(counter => {
      const at = counterPosition(table, counter);
      return [counter.label, at.x - x, at.y - y];
    });
    put('Stunned');
    put('Confused', { x: x + 40, y: y - 60 });
    // Let go just below the card, which is where it belongs anyway.
    put('Tough', { x, y: y + 150 });
    expect(places()).toEqual([['Stunned', 0, 132.5], ['Confused', 0, 169.5], ['Tough', 0, 206.5]]);

    table = applyAction(table, { type: 'rotate', stackIds: [id], by: 90 });
    expect(places()[0]).toEqual(['Stunned', 0, 104]);
    table = applyAction(table, { type: 'rotate', stackIds: [id], by: -90 });
    table = applyAction(table, { type: 'removeCounter', counterId: table.counters[0].id });
    expect(places()).toEqual([['Confused', 0, 132.5], ['Tough', 0, 169.5]]);

    // Pulled away it lies loose, and a token without a status card's reach does too.
    table = applyAction(table, { type: 'moveCounter', counterId: table.counters[0].id, x: x + 400, y });
    expect(table.counters[0].stackId).toBeUndefined();
    table = applyAction(table, { type: 'addCounter', label: 'Acceleration', value: null, x, y: y + 150 });
    expect(table.counters.at(-1)).toMatchObject({ value: null, x, y: y + 150 });
    expect(counterKind(table.counters.at(-1)!)).toBe('acceleration');
    expect(parseTable(JSON.parse(JSON.stringify(table)))?.counters).toHaveLength(3);
  });

  it('finds a spot that covers no other counter', () => {
    let table = EMPTY_TABLE;
    for (let count = 0; count < 4; count += 1) {
      table = applyAction(table, { type: 'addCounter', label: 'Threat', value: 1, ...openCounterSpot(table, 0, 0) });
    }
    expect(new Set(table.counters.map(({ y }) => y)).size).toBe(4);
  });

  it('reads every label, older ones too, as one of the types', () => {
    const kinds = [['Damage', 1], ['threat', 0], ['All purpose', 1], ['Health', 10], ['Web', 2], ['Stunned', null]] as const;
    expect(kinds.map(([label, value]) => counterKind({ label, value }))).toEqual(['damage', 'threat', 'general', 'health', 'general', 'status']);
  });

  it('keeps one first player token, which moves when it is added again', () => {
    const first = (x: number): Action => ({ type: 'addCounter', label: 'First player', value: startingValue('First player'), x, y: 900 });
    const table = run([first(0), { type: 'addCounter', label: 'Health', value: startingValue('Health'), x: 0, y: 0 }, first(400)]);
    expect(table.counters.map(({ label, value, x }) => [label, value, x])).toEqual([['Health', 10, 0], ['First player', null, 400]]);
    expect(counterKind(table.counters[1])).toBe('first');
    expect(parseTable(JSON.parse(JSON.stringify(table)))?.counters).toEqual(table.counters);
  });

  it('stays between 0 and 999, and markers have no number', () => {
    let table = run([{ type: 'addCounter', label: 'Threat', value: 1, x: 0, y: 0 }, { type: 'addCounter', label: 'Tough', value: null, x: 0, y: 0 }]);
    const change = (index: number, by: number) => { table = applyAction(table, { type: 'changeCounter', counterId: table.counters[index].id, by }); };
    change(0, -5); change(1, 3);
    expect(table.counters.map(counter => counter.value)).toEqual([0, null]);
    change(0, 5000);
    expect(table.counters[0].value).toBe(999);
  });
});

describe('undo', () => {
  it('returns a drawn card to its deck without switching hands back', () => {
    let history = startHistory(run([deckOf('player', ['a', 'b']), { type: 'addHand' }]));
    history = historyReducer(history, { type: 'do', action: draw(history.present, 1) });
    history = historyReducer(history, { type: 'switchHand', hand: 1 });
    history = historyReducer(history, { type: 'undo' });
    expect([history.present.hands[0].length, history.present.activeHand]).toEqual([0, 1]);
    expect(historyReducer(history, { type: 'redo' }).present.hands[0].length).toBe(1);
  });

  it('treats a joined action as part of the step before it', () => {
    let history = startHistory(run([deckOf('player', ['a', 'b'], true)]));
    const start = history.present;
    history = historyReducer(history, { type: 'do', action: { type: 'takeTop', stackId: start.stacks[0].id } });
    history = historyReducer(history, { type: 'do', sameStep: true, action: { type: 'drop', stackIds: [history.present.stacks[1].id], dx: 300, dy: 0 } });
    expect(history.present.stacks.length).toBe(2);
    expect(historyReducer(history, { type: 'undo' }).present).toEqual(start);
  });
});

describe('no action loses or duplicates a card', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('holds for random sequence %i', seed => {
    let state = seed * 7919;
    const random = (limit: number) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor((state / 2147483648) * limit); };
    let history = startHistory(run([
      deckOf('player', 'abcdabcdab'.split('')), { type: 'addHand' }, deckOf('encounter', 'abcabc'.split('')),
      { type: 'import', x: 0, y: 0, payload: { faces, piles: [{ side: 'player', cards: [{ code: 'hero', faceUp: false }] }] } },
      { type: 'addCounter', label: 'Damage', value: 0, x: 0, y: 0 },
    ]));
    const expected = allCards(history.present).map(card => card.id).sort();

    for (let step = 0; step < 400; step += 1) {
      const table = history.present;
      const pick = <T,>(items: readonly T[]) => items[random(items.length)];
      const stackIds = Array.from(new Set([pick(table.stacks)?.id, pick(table.stacks)?.id].filter(Boolean)));
      const stackId = stackIds[0] ?? 'none';
      const cardIds = [pick(allCards(table)).id, pick(allCards(table)).id];
      const owner = pick<Owner>([0, 1, 'encounter']);
      const events: HistoryAction[] = ([
        { type: 'drop', stackIds: stackIds.slice(0, 1 + random(2)), dx: random(400) - 200, dy: random(400) - 200 },
        { type: 'takeTop', stackId },
        { type: 'moveCards', cardIds, to: { kind: 'hand', hand: random(6), index: random(4) } },
        { type: 'moveCards', cardIds, to: { kind: 'stack', stackId, place: pick(['top', 'bottom'] as const) } },
        { type: 'moveCards', cardIds, to: { kind: 'table', x: random(500), y: random(500), faceUp: random(2) === 0 } },
        { type: 'moveCards', cardIds, to: { kind: 'discard' } },
        { type: 'moveCards', cardIds, to: { kind: 'trash' } },
        { type: 'rotate', stackIds, by: 90 }, { type: 'flip', stackIds }, { type: 'shuffle', stackId, seed: step },
        { type: 'gather', stackIds }, { type: 'spread', stackId }, { type: 'reshuffle', owner, seed: step },
        { type: 'setOwner', stackIds, owner }, { type: 'addHand' }, { type: 'removeHand' },
        { type: 'moveCounter', counterId: table.counters[0]?.id ?? 'none', x: random(400) - 200, y: random(400) - 200 },
      ] as Action[]).map(action => ({ type: 'do', action, sameStep: random(5) === 0 }));
      const event = pick([...events, { type: 'undo' }, { type: 'redo' }, { type: 'switchHand', hand: random(5) }] as HistoryAction[]);
      history = historyReducer(history, event);

      expect(allCards(history.present).map(card => card.id).sort(), `step ${step}`).toEqual(expected);
      expect(history.present.stacks.every(stack => stack.cards.length > 0)).toBe(true);
      expect(new Set(history.present.stacks.map(({ id }) => id)).size).toBe(history.present.stacks.length);
      // Only a trashed card takes its counter along, and undo or redo may cross that.
      const mayChangeCounters = event.type === 'undo' || event.type === 'redo'
        || (event.type === 'do' && event.action.type === 'moveCards' && event.action.to.kind === 'trash');
      if (!mayChangeCounters) expect(history.present.counters.length).toBe(table.counters.length);
    }
    expect(parseTable(JSON.parse(JSON.stringify(history.present)))).toEqual(JSON.parse(JSON.stringify(history.present)));
  });
});

describe('the trash', () => {
  const trash = (cardIds: string[]): Action => ({ type: 'moveCards', cardIds, to: { kind: 'trash' } });

  it('keeps cards out of every pile until they are pulled back to their owner', () => {
    let table = run([deckOf('player', ['a', 'b', 'c']), deckOf('encounter', ['d'])]);
    const [c1, b1, a1] = findPile(table, 0, 'deck')!.cards.map(card => card.id);
    table = applyAction(table, { type: 'moveCards', cardIds: [b1], to: { kind: 'discard' } });
    table = applyAction(table, trash([a1, c1]));
    // The top card of what was trashed is the newest.
    expect(table.trash.map(card => card.id)).toEqual([c1, a1]);
    table = applyAction(table, { type: 'reshuffle', owner: 0, seed: 1 });
    expect(findPile(table, 0, 'deck')!.cards.map(card => card.id)).toEqual([b1]);
    table = applyAction(table, { type: 'moveCards', cardIds: [a1], to: { kind: 'discard' } });
    expect(findPile(table, 0, 'discard')!.cards.map(card => card.id)).toEqual([a1]);
    expect(table.trash.map(card => card.id)).toEqual([c1]);
    expect(applyAction(table, { type: 'clear' }).trash).toEqual([]);
  });

  it('takes the counters of a card that is gone, but not those of a pile that remains', () => {
    let table = run([deckOf('player', ['a', 'b']), { type: 'addCounter', label: 'Damage', value: 2, x: 900, y: 900 }]);
    const [deck] = table.stacks;
    table = applyAction(table, { type: 'addCounter', label: 'Tough', value: null, x: 0, y: 0, stackId: deck.id });
    table = applyAction(table, trash([deck.cards[1].id]));
    expect(table.counters).toHaveLength(2);
    table = applyAction(table, trash([deck.cards[0].id]));
    expect(table.counters.map(({ label }) => label)).toEqual(['Damage']);
  });

  it('gives cards of a removed hand an owner who is still there', () => {
    let table = run([deckOf('player', ['a', 'b']), { type: 'addHand' }]);
    table = applyAction(table, { type: 'setOwner', stackIds: [table.stacks[0].id], owner: 1 });
    table = applyAction(table, trash(table.stacks[0].cards.map(card => card.id)));
    table = applyAction(table, { type: 'removeHand' });
    expect([table.hands.length, ...table.trash.map(card => card.owner)]).toEqual([1, 0, 0]);
  });
});

describe('a saved table', () => {
  const saved = () => JSON.parse(JSON.stringify(run([deckOf('player', ['a', 'b'])])));

  it('keeps counters saved before there were three types', () => {
    const table = saved();
    table.counters = [
      { id: 'k90', label: 'Health', value: 10, x: 0, y: 0, stackId: table.stacks[0].id },
      { id: 'k91', label: 'My own', value: 3, x: 5, y: 5 },
      { id: 'k92', label: 'Tough', value: null, x: 0, y: -50 },
    ];
    expect(parseTable(table)?.counters).toEqual(table.counters);
    // A status marker saved over its card's name moves below the card, with nothing converted.
    const [stack] = table.stacks;
    expect(counterPosition(table, { id: 'k93', label: 'Tough', value: null, x: 0, y: -50, stackId: stack.id })).toMatchObject({ x: stack.x });
    expect(counterKind({ label: 'Acceleration', value: 3 })).toBe('general');
  });

  it('refuses a table whose stacks or counters share an ID', () => {
    const table = saved();
    table.stacks.push({ ...table.stacks[0], cards: [{ ...table.stacks[0].cards[0], id: 'c999' }] });
    expect(parseTable(table)).toBeNull();
  });

  it('moves the next ID past every ID in use, so a new stack never takes one', () => {
    const table = saved();
    // Saved with its next ID not yet moved past this counter's.
    table.counters = [{ id: `k${table.nextId}`, label: 'Damage', value: 1, x: 0, y: 0 }];
    const parsed = parseTable(table) as Table;
    expect(parsed.nextId).toBe(table.nextId + 1);
    const ids = applyAction(parsed, { type: 'addCounter', label: 'Damage', value: 1, x: 900, y: 900 }).counters.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has an empty trash when saved before there was one', () => {
    const { trash, ...table } = saved();
    expect(trash).toEqual([]);
    expect(parseTable(table)?.trash).toEqual([]);
  });

  it('is refused when any part is malformed', () => {
    expect(parseTable(saved())).not.toBeNull();
    const broken: Array<(table: ReturnType<typeof saved>) => void> = [
      table => { table.version = 2; },
      table => { table.hands = []; },
      table => { table.activeHand = 3; },
      table => { table.trash = [{ id: 'c90' }]; },
      table => { table.trash = [table.stacks[0].cards[0]]; },
      table => { table.stacks[0].cards[0].code = 'missing'; },
      table => { table.stacks[0].cards[0].id = table.stacks[0].cards[1].id; },
      table => { table.stacks[0].x = 'left'; },
      table => { table.faces.a.front.image = 'https://example.com/card.jpg'; },
    ];
    for (const damage of broken) {
      const table = saved();
      damage(table);
      expect(parseTable(table), damage.toString()).toBeNull();
    }
    expect(parseTable(null)).toBeNull();
  });
});

describe('a card that opens like a book', () => {
  const side = (name: string, size?: { width: number; height: number }) => ({ name, type: 'Hero', image: null, ...(size ? { size } : {}) });
  const start = (cards = ['angel']): Table => applyAction(EMPTY_TABLE, {
    type: 'import', x: 0, y: 0,
    payload: {
      faces: {
        angel: { front: side('Angel'), back: side('Warren'), open: side('Archangel', { width: 254, height: 183 }) },
        plain: { front: side('Plain') },
      },
      piles: cards.map(code => ({ side: 'player' as const, cards: [{ code, faceUp: false }] })),
    },
  });
  const showing = (table: Table, stack = table.stacks.at(-1)!) => visibleSide(table, topCard(stack))?.name;
  const opened = (table: Table) => applyAction(table, {
    type: 'showForm', stackId: table.stacks.find(({ cards }) => cards[0].code === 'angel')!.id, form: 'open' });
  const anyOpen = (table: Table) => [...table.stacks.flatMap(({ cards }) => cards), ...table.hands.flat(), ...table.trash].some(card => card.open);

  it('goes through all three forms as it is flipped', () => {
    let table = start();
    const flip: Action = { type: 'flip', stackIds: [table.stacks[0].id] };
    const seen = [showing(table)];
    for (let step = 0; step < 3; step += 1) { table = applyAction(table, flip); seen.push(showing(table)); }
    expect(seen).toEqual(['Warren', 'Angel', 'Archangel', 'Warren']);
    expect(anyOpen(table)).toBe(false);
  });

  it('is as large as its opened side, turned with the card, and a status card hangs below it', () => {
    const table = applyAction(opened(start()), { type: 'addCounter', label: 'Stunned', value: null, x: 0, y: 0, stackId: start().stacks[0].id });
    const [stack] = table.stacks;
    expect(stackSize(table, stack)).toEqual({ width: 254, height: 183 });
    expect(halfSize(table, { ...stack, rotation: 90 })).toEqual({ x: 91.5, y: 127 });
    const turned = applyAction(table, { type: 'rotate', stackIds: [stack.id], by: 90 });
    expect(counterPosition(turned, turned.counters[0]).y - counterPosition(table, table.counters[0]).y).toBe(127 - 91.5);
  });

  it('closes wherever it is moved', () => {
    const table = opened(start(['angel', 'plain']));
    const angel = table.stacks.at(-1)!;
    const plain = table.stacks[0];
    expect(showing(table)).toBe('Archangel');
    const cardIds = [angel.cards[0].id];
    const moves: Action[] = [
      { type: 'moveCards', cardIds, to: { kind: 'hand', hand: 0 } },
      { type: 'moveCards', cardIds, to: { kind: 'discard' } },
      { type: 'moveCards', cardIds, to: { kind: 'trash' } },
      { type: 'moveCards', cardIds, to: { kind: 'stack', stackId: plain.id, place: 'top' } },
      { type: 'moveCards', cardIds: [plain.cards[0].id], to: { kind: 'stack', stackId: angel.id, place: 'top' } },
      { type: 'gather', stackIds: [angel.id, plain.id] },
      { type: 'drop', stackIds: [angel.id], dx: plain.x - angel.x, dy: plain.y - angel.y },
    ];
    for (const move of moves) expect(anyOpen(applyAction(table, move)), JSON.stringify(move)).toBe(false);
    // Moving or turning it on the table does not.
    expect(anyOpen(applyAction(table, { type: 'drop', stackIds: [angel.id], dx: 900, dy: 0 }))).toBe(true);
  });

  it('changes form on top of a pile, as a villain does, while a flip still turns the pile over', () => {
    const two = start(['plain', 'angel']);
    const pile = applyAction(two, { type: 'gather', stackIds: two.stacks.map(({ id }) => id) });
    const table = applyAction(pile, { type: 'showForm', stackId: pile.stacks[0].id, form: 'open' });
    expect(showing(table)).toBe('Archangel');
    const flipped = applyAction(table, { type: 'flip', stackIds: [table.stacks[0].id] });
    expect(flipped.stacks[0].cards.map(({ code }) => code)).toEqual(['angel', 'plain']);
    expect(anyOpen(flipped)).toBe(false);
  });

  it('leaves a deck alone', () => {
    const table = start();
    const deck = { ...table, stacks: [{ ...table.stacks[0], role: { kind: 'deck' as const, owner: 0 } }] };
    expect(applyAction(deck, { type: 'showForm', stackId: deck.stacks[0].id, form: 'open' })).toBe(deck);
  });

  it('is saved, and a damaged size is refused', () => {
    const saved = JSON.parse(JSON.stringify(opened(start())));
    expect(parseTable(saved)).toEqual(saved);
    saved.faces.angel.open.size.width = 1e9;
    expect(parseTable(saved)).toBeNull();
  });
});
