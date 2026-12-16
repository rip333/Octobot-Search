import { describe, expect, it } from 'vitest';
import { CatalogCard, DECK_POOL, catalogCard } from '@/utils/cardCatalog';
import { Deck, EMPTY_DECK, chooseHero, deckSize, isAllowed, parseDeck, setCopies, toggleAspect, validateDeck } from './deck';
import { formatDeckText, readDecklist } from './deckText';

const pool = (test: (card: CatalogCard) => boolean, count: number) => {
  const cards = DECK_POOL.filter(test).slice(0, count);
  expect(cards.length).toBe(count);
  return cards;
};
const singles = (cards: CatalogCard[]) => Object.fromEntries(cards.map(card => [card.id, 1]));
const build = (heroId: string, aspects: string[], cards: CatalogCard[]): Deck =>
  ({ version: 1, heroId, aspects, cards: singles(cards) });
const of = (aspect: string) => (card: CatalogCard) => card.aspect === aspect;

describe('deck rules', () => {
  it('asks for a hero first', () => {
    expect(validateDeck(EMPTY_DECK)).toEqual(['Choose a hero.']);
  });

  it('accepts 40 to 50 cards, counting the hero\'s 15', () => {
    expect(validateDeck(build('spider_man', ['Justice'], pool(of('Justice'), 25)))).toEqual([]);
    expect(validateDeck(build('spider_man', ['Justice'], pool(of('Justice'), 35)))).toEqual([]);
    expect(validateDeck(build('spider_man', ['Justice'], pool(of('Justice'), 24)))[0]).toMatch(/at least 1 more/);
    expect(validateDeck(build('spider_man', ['Justice'], pool(of('Justice'), 36)))[0]).toMatch(/Remove at least 1/);
  });

  it('counts 15 for heroes whose kit has a set-aside sixteenth card', () => {
    expect(deckSize({ ...EMPTY_DECK, heroId: 'rogue' })).toBe(15);
  });

  it('flags an aspect the deck does not use, but not basic cards', () => {
    const deck = build('spider_man', ['Justice'], [...pool(of('Justice'), 20), ...pool(of('Basic'), 4), ...pool(of('Aggression'), 1)]);
    expect(validateDeck(deck)).toEqual([expect.stringMatching(/is Aggression, which this deck does not use/)]);
  });

  it('caps copies at the printed limit', () => {
    const card = catalogCard('01084')!;
    expect(setCopies(EMPTY_DECK, card, 5).cards).toEqual({ '01084': 1 });
    expect(setCopies({ ...EMPTY_DECK, cards: { '01084': 1 } }, card, 0).cards).toEqual({});
    expect(validateDeck({ ...build('spider_man', ['Justice'], pool(of('Justice'), 25)), cards: { '01084': 3 } }).join())
      .toMatch(/Nick Fury: 3 copies, but the limit is 1/);
  });

  it('keeps as many aspects as the hero allows', () => {
    const two = toggleAspect(toggleAspect(chooseHero(EMPTY_DECK, 'spider_woman'), 'Justice'), 'Protection');
    expect(two.aspects).toEqual(['Justice', 'Protection']);
    expect(toggleAspect(two, 'Aggression').aspects).toEqual(['Protection', 'Aggression']);
    expect(chooseHero(two, 'spider_man').aspects).toEqual(['Justice']);
  });
});

describe('heroes with their own deckbuilding rules', () => {
  it('Spider-Woman needs equal numbers from two aspects', () => {
    const even = build('spider_woman', ['Justice', 'Protection'], [...pool(of('Justice'), 13), ...pool(of('Protection'), 13)]);
    expect(validateDeck(even)).toEqual([]);
    const uneven = build('spider_woman', ['Justice', 'Protection'], [...pool(of('Justice'), 14), ...pool(of('Protection'), 12)]);
    expect(validateDeck(uneven)).toEqual([expect.stringMatching(/equal numbers.*Justice 14, Protection 12/)]);
  });

  it('Adam Warlock needs four equal aspects and one copy of each card', () => {
    const aspects = ['Aggression', 'Justice', 'Leadership', 'Protection'];
    const deck = build('warlock', aspects, aspects.flatMap(aspect => pool(of(aspect), 7)));
    expect(validateDeck(deck)).toEqual([]);
    const [first] = Object.keys(deck.cards);
    expect(validateDeck({ ...deck, cards: { ...deck.cards, [first]: 2 } }).join()).toMatch(/the limit is 1/);
  });

  const trait = (card: CatalogCard, ...names: string[]) => card.traits.some(name => names.includes(name.toUpperCase()));
  it.each([
    ['gam', (card: CatalogCard) => card.type === 'Event' && trait(card, 'ATTACK', 'THWART'), 6],
    ['maria_hill', (card: CatalogCard) => card.type === 'Support' && trait(card, 'S.H.I.E.L.D.'), 3],
  ])('%s may take a limited number of cards from other aspects', (heroId, allowed, max) => {
    const other = (card: CatalogCard) => !['Justice', 'Basic'].includes(card.aspect) && allowed(card);
    const candidates = DECK_POOL.filter(other);
    const deck = (count: number) => build(heroId, ['Justice'], [...pool(of('Justice'), 25), ...candidates.slice(0, count)]);
    expect(candidates.length).toBeGreaterThanOrEqual(max);
    expect(validateDeck(deck(max))).toEqual([]);
    if (candidates.length > max) expect(validateDeck(deck(max + 1))).toEqual([expect.stringMatching(/from other aspects/)]);
  });

  it.each([
    ['cyclops', (card: CatalogCard) => card.type === 'Ally' && trait(card, 'X-MEN')],
    ['cable', (card: CatalogCard) => card.type === 'Player Side Scheme'],
    ['wonder_man', (card: CatalogCard) => card.type === 'Event' && card.resources.includes('e')],
  ])('%s may take one kind of card from any aspect', (heroId, allowed) => {
    const [card] = pool(candidate => candidate.aspect === 'Aggression' && allowed(candidate), 1);
    expect(isAllowed({ ...EMPTY_DECK, heroId, aspects: ['Justice'] }, card)).toBe(true);
    expect(isAllowed({ ...EMPTY_DECK, heroId: 'spider_man', aspects: ['Justice'] }, card)).toBe(false);
  });
});

describe('a stored deck', () => {
  it('survives a round trip', () => {
    const deck = build('spider_man', ['Justice'], pool(of('Justice'), 3));
    expect(parseDeck(JSON.parse(JSON.stringify(deck)))).toEqual(deck);
  });

  it.each([null, 7, [], {}, { version: 2, aspects: [], cards: {} }, { version: 1, aspects: 'x', cards: {} }])(
    'starts empty for %j', value => expect(parseDeck(value)).toEqual(EMPTY_DECK));

  it('drops parts it does not recognize', () => {
    expect(parseDeck({ version: 1, heroId: 'nobody', aspects: ['Justice', 'Chaos'], cards: { '01084': 1, zzz: 2, '01079': -1 } }))
      .toEqual({ version: 1, heroId: null, aspects: ['Justice'], cards: { '01084': 1 } });
  });
});

describe('deck text', () => {
  it('writes one line per card and names the ambiguous ones', () => {
    const dropKick = DECK_POOL.find(card => card.name === 'Drop Kick')!;
    const { text, ambiguous } = formatDeckText({ ...EMPTY_DECK, heroId: 'spider_man', cards: { '01084': 1, [dropKick.id]: 3 } });
    expect(text).toBe('1x Nick Fury\n3x Drop Kick');
    expect(ambiguous.map(({ card }) => card.name)).toEqual(['Nick Fury']);
  });

  it('reads the same text back, tolerating spacing and a missing count', () => {
    const { lines } = readDecklist('3x Drop Kick\r\n\n 2 drop kick \nDrop Kick\n1x Nobody At All');
    expect(lines.map(line => [line.copies, line.matches.length])).toEqual([[3, 1], [2, 1], [1, 1], [1, 0]]);
  });

  it('never guesses between cards that share a name, but accepts a subname', () => {
    expect(readDecklist('1x Spider-Man').lines[0].matches.length).toBeGreaterThan(1);
    expect(readDecklist('1x Spider-Man (Hobie Brown)').lines[0].matches.map(card => card.subname)).toEqual(['Hobie Brown']);
  });
});
