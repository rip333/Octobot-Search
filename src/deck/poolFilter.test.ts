import { describe, expect, it } from 'vitest';
import cardText from '@/data/card-text.json';
import { ASPECTS, BASIC, DECK_POOL } from '@/utils/cardCatalog';
import { EMPTY_DECK } from './deck';
import { NO_FILTER, PoolFilter, filterPool } from './poolFilter';

const EVERY_ASPECT = [...ASPECTS, BASIC];
const RULES = cardText as Record<string, string>;
const find = (search: string, filter: Partial<PoolFilter> = {}) =>
  filterPool(EMPTY_DECK, { ...NO_FILTER, scope: 'all', aspects: EVERY_ASPECT, search, ...filter });

describe('the deckbuilder card search', () => {
  it('has rules text for every card in the pool', () => {
    expect(DECK_POOL.filter(card => !RULES[card.id]).map(card => card.name)).toEqual([]);
  });

  it('finds cards by what their text says', () => {
    const cards = find('stun');
    expect(cards.length).toBeGreaterThan(10);
    expect(cards.length).toBeLessThan(DECK_POOL.length);
    for (const card of cards) expect(`${card.name} ${card.subname} ${card.traits.join(' ')} ${RULES[card.id]}`).toMatch(/stun/i);
  });

  it('finds every card with a trait', () => {
    const ids = find('avenger').map(card => card.id);
    for (const card of DECK_POOL.filter(({ traits }) => traits.includes('Avenger'))) expect(ids).toContain(card.id);
  });

  it('lists name and trait matches before cards that only mention the words', () => {
    const cards = find('avenger');
    const named = cards.map(card => /avenger/i.test([card.name, card.subname, ...card.traits].join(' ')));
    expect(named).toContain(false);
    expect(named.lastIndexOf(true)).toBeLessThan(named.indexOf(false));
    expect(find('nick fury')[0].name).toBe('Nick Fury');
  });

  it('lets one search mix a trait with rules text', () => {
    const cards = find('avenger draw');
    expect(cards.some(card => card.traits.includes('Avenger') && /\bdraw/i.test(RULES[card.id]))).toBe(true);
    expect(cards.length).toBeLessThan(find('avenger').length);
  });

  it('matches a quoted phrase whole, and separate words in any order', () => {
    const phrase = find('"draw 1 card"');
    expect(phrase.length).toBeGreaterThan(0);
    for (const card of phrase) expect(RULES[card.id]).toMatch(/draw 1 card/i);
    expect(find('card 1 draw').length).toBeGreaterThan(phrase.length);
  });

  it('matches rules text only from the start of a word', () => {
    expect(find('threat').map(card => card.id)).toContain('01052');
    expect(find('hreat').map(card => card.id)).not.toContain('01052');
  });

  it('shows any of the chosen card types, and every type when none is chosen', () => {
    const count = (types: string[]) => find('', { types }).length;
    expect(new Set(find('', { types: ['Ally', 'Event'] }).map(card => card.type))).toEqual(new Set(['Ally', 'Event']));
    expect(count(['Ally', 'Event'])).toBe(count(['Ally']) + count(['Event']));
    expect(count([])).toBe(DECK_POOL.length);
  });

  it('shows what the deck allows by default, and every card in the All scope', () => {
    const aspects = (filter: Partial<PoolFilter>) =>
      new Set(filterPool({ ...EMPTY_DECK, aspects: ['Justice'] }, { ...NO_FILTER, ...filter }).map(card => card.aspect));
    expect(aspects({})).toEqual(new Set(['Justice', 'Basic']));
    expect(aspects({ scope: 'all' })).toEqual(new Set(EVERY_ASPECT));
  });

  it('narrows the chosen scope by aspect instead of replacing it', () => {
    const deck = { ...EMPTY_DECK, aspects: ['Justice'] };
    const aspects = (filter: Partial<PoolFilter>) => new Set(filterPool(deck, { ...NO_FILTER, ...filter }).map(card => card.aspect));
    expect(aspects({ aspects: ['Aggression', 'Protection'] })).toEqual(new Set());
    expect(aspects({ aspects: ['Justice'] })).toEqual(new Set(['Justice']));
    expect(aspects({ scope: 'all', aspects: ['Aggression', 'Protection'] })).toEqual(new Set(['Aggression', 'Protection']));
  });

  it('accepts several costs and several resources', () => {
    const costs = new Set(find('', { costs: ['1', '5'] }).map(card => Math.min(card.cost ?? -1, 5)));
    expect(costs).toEqual(new Set([1, 5]));
    const either = find('', { resources: ['p', 'm'] });
    expect(either.every(card => /[pm]/.test(card.resources))).toBe(true);
    expect(either.length).toBeGreaterThan(find('', { resources: ['p'] }).length);
  });

  it('combines the search with cost and resource', () => {
    const cards = find('damage', { costs: ['2'], resources: ['p'] });
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(card).toMatchObject({ cost: 2, resources: expect.stringContaining('p') });
    expect(find('', { costs: ['5'] }).every(card => card.cost !== null && card.cost >= 5)).toBe(true);
  });
});
