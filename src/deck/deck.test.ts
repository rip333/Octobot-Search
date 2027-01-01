import { describe, expect, it } from 'vitest';
import { CatalogCard, DECK_POOL, catalogCard } from '@/utils/cardCatalog';
import { Deck, EMPTY_DECK, deckSize, parseDeck, setCopies, validateDeck } from './deck';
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

  it('caps copies at the printed limit', () => {
    const card = catalogCard('01084')!;
    expect(setCopies(EMPTY_DECK, card, 5).cards).toEqual({ '01084': 1 });
    expect(setCopies({ ...EMPTY_DECK, cards: { '01084': 1 } }, card, 0).cards).toEqual({});
    expect(validateDeck({ ...build('spider_man', ['Justice'], pool(of('Justice'), 25)), cards: { '01084': 3 } }).join())
      .toMatch(/Nick Fury: 3 copies, but the limit is 1/);
  });

  it('leaves aspects to the player', () => {
    const deck = build('spider_man', ['Leadership'], [...pool(of('Justice'), 20), ...pool(of('Basic'), 4), ...pool(of('Aggression'), 1)]);
    expect(validateDeck(deck)).toEqual([]);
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

  it('leaves out the quotes printed around some names, which the simulator does not know', () => {
    expect(formatDeckText({ ...EMPTY_DECK, cards: { 48016: 3 } }).text).toBe('3x Come Get Me, Bub!');
    const quoted = DECK_POOL.filter(card => card.name.includes('"'));
    expect(quoted.length).toBeGreaterThan(10);
    const { text } = formatDeckText({ ...EMPTY_DECK, cards: singles(quoted) });
    expect(text).not.toContain('"');
    expect(readDecklist(text).lines.map(line => line.matches.length)).toEqual(quoted.map(() => 1));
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
