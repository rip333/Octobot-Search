import { describe, expect, it } from 'vitest';
import { ASPECTS, BASIC, CatalogCard, DECK_POOL, catalogCard } from '@/utils/cardCatalog';
import { Deck, EMPTY_DECK, chooseHero, copyLimit, isAllowed, setCopies, toggleAspect, validateDeck } from './deck';
import { NO_FILTER, PoolFilter, filterPool, isFiltered, parseFilter, parseQuery, sortCards } from './poolFilter';

const EVERY_ASPECT = [...ASPECTS, BASIC];
const all = (search: string, filter: Partial<PoolFilter> = {}, deck: Deck = EMPTY_DECK) =>
  filterPool(deck, { ...NO_FILTER, scope: 'all', search, ...filter });
const card = (id: string) => catalogCard(id) as CatalogCard;
const deckFor = (heroId: string, ...aspects: string[]) =>
  aspects.reduce(toggleAspect, chooseHero(EMPTY_DECK, heroId));

describe('pool search operators', () => {
  it('filters by type, cost, resource, aspect and trait', () => {
    expect(all('t:ally').every(found => found.type === 'Ally')).toBe(true);
    expect(all('c<=2').every(found => found.cost !== null && found.cost >= 0 && found.cost <= 2)).toBe(true);
    expect(all('c>=5').every(found => (found.cost ?? 0) >= 5)).toBe(true);
    expect(all('c:x').map(found => found.id)).toContain('58018');
    expect(all('r:physical').every(found => found.resources.includes('p'))).toBe(true);
    expect(all('a:basic').every(found => found.aspect === BASIC)).toBe(true);
    expect(all("a:'pool").every(found => found.aspect === "'Pool")).toBe(true);
    const xmen = all('trait:x-men');
    expect(xmen.length).toBeGreaterThan(0);
    expect(xmen.every(found => found.traits.some(trait => trait.toUpperCase() === 'X-MEN'))).toBe(true);
  });

  it('never counts an absent or X cost as a number', () => {
    expect(all('c<=2').some(found => found.cost === null || found.cost === -1)).toBe(false);
    expect(all('c:0').every(found => found.cost === 0)).toBe(true);
  });

  it('finds a rules phrase only in rules text', () => {
    const found = all('text:"draw 1 card"');
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThanOrEqual(all('"draw 1 card"').length);
  });

  it('negates any term with a leading minus', () => {
    const allies = all('t:ally').length;
    const notXmen = all('t:ally -trait:x-men');
    expect(notXmen.length).toBe(allies - all('t:ally trait:x-men').length);
    expect(all('damage -t:event').some(found => found.type === 'Event')).toBe(false);
    expect(all('-"draw 1 card"').length).toBe(DECK_POOL.length - all('"draw 1 card"').length);
  });

  it('combines operators with plain words and chips by AND, chip values by OR', () => {
    const mixed = all('t:event damage', { costs: ['0', '1'] });
    expect(mixed.length).toBeGreaterThan(0);
    for (const found of mixed) expect([found.type, found.cost]).toEqual(['Event', expect.toSatisfy((cost: number) => cost <= 1)]);
    expect(all('t:ally,event').length).toBe(all('t:ally').length + all('t:event').length);
  });

  it('knows what is in the deck', () => {
    const deck = setCopies(EMPTY_DECK, card('01050'), 1);
    expect(all('in:deck', {}, deck).map(found => found.id)).toEqual(['01050']);
    expect(all('-in:deck', {}, deck)).toHaveLength(DECK_POOL.length - 1);
    expect(filterPool(deck, { ...NO_FILTER, scope: 'all', search: 'in:maybe' }, { '01058': 2 }).map(found => found.id)).toEqual(['01058']);
  });

  it('keeps ordinary punctuation as text and explains mistakes', () => {
    expect(parseQuery('S.H.I.E.L.D.').hints).toEqual([]);
    expect(all('S.H.I.E.L.D.').length).toBeGreaterThan(0);
    expect(parseQuery('Spider-Man').words.length).toBeGreaterThan(0);
    expect(parseQuery('c<=x').hints[0]).toMatch(/not a cost/);
    expect(parseQuery('r:purple').hints[0]).toMatch(/physical/);
    expect(parseQuery('zz:top').hints[0]).toMatch(/not a filter/);
    expect(parseQuery('zz:top').words).not.toEqual([]);
    expect(parseQuery('"draw 1').hints[0]).toMatch(/quote is not closed/);
    expect(all('"draw 1').length).toBeGreaterThan(0);
  });

  it('ignores a filter it could not read instead of emptying the list', () => {
    expect(all('c<=x').length).toBe(DECK_POOL.length);
  });
});

describe('pool membership and scope', () => {
  it('shows cards in the deck, outside it, or either', () => {
    const deck = setCopies(EMPTY_DECK, card('01083'), 1);
    expect(all('', { membership: ['in'] }, deck).map(found => found.id)).toEqual(['01083']);
    expect(all('', { membership: ['out'] }, deck)).toHaveLength(DECK_POOL.length - 1);
    expect(all('', { membership: ['in', 'out'] }, deck)).toHaveLength(DECK_POOL.length);
  });

  it('reports when anything narrows the list', () => {
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, scope: 'all' })).toBe(false);
    expect(isFiltered({ ...NO_FILTER, membership: ['in'] })).toBe(true);
  });
});

describe('pool sorting', () => {
  it('sorts stably, with ties broken by name then ID', () => {
    const cards = all('', { sort: 'cost' });
    const ranks = cards.map(found => (found.cost === null ? 1000 : found.cost === -1 ? 999 : found.cost));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    const zero = cards.filter(found => found.cost === 0);
    expect(zero.map(found => `${found.name}|${found.id}`)).toEqual(zero.map(found => `${found.name}|${found.id}`).sort((a, b) => {
      const [an, ai] = a.split('|'); const [bn, bi] = b.split('|');
      return an.localeCompare(bn) || ai.localeCompare(bi);
    }));
    expect(cards.at(-1)?.cost).toBeNull();
  });

  it('keeps same-title cards apart by ID', () => {
    const hawkeyes = all('', { sort: 'name' }).filter(found => found.name === 'Hawkeye').map(found => found.id);
    expect(hawkeyes).toEqual([...hawkeyes].sort());
    expect(hawkeyes.length).toBeGreaterThan(1);
  });

  it('sorts by copies in the deck, most first', () => {
    const deck = setCopies(setCopies(EMPTY_DECK, card('01083'), 1), card('01087'), 3);
    expect(sortCards([card('01050'), card('01083'), card('01087')], 'copies', deck).map(found => found.id)).toEqual(['01087', '01083', '01050']);
  });

  it('sorts before paging, so the first page is the first of the whole list', () => {
    const byType = all('', { sort: 'type' });
    expect(byType.slice(0, 60).every(found => found.type <= byType[60].type)).toBe(true);
  });
});

describe('stored filters', () => {
  it('restores a valid filter and drops unknown values', () => {
    const stored = { ...NO_FILTER, scope: 'all', types: ['Ally', 'Spaceship'], costs: ['2', '9'], resources: ['p', 'pm'] };
    expect(parseFilter(stored)).toEqual({ ...NO_FILTER, scope: 'all', types: ['Ally'], costs: ['2'], resources: ['p'] });
  });

  it('refuses anything unreadable', () => {
    expect(parseFilter(null)).toBeNull();
    expect(parseFilter({ ...NO_FILTER, scope: 'mine' })).toBeNull();
    expect(parseFilter({ ...NO_FILTER, sort: 'price' })).toBeNull();
    expect(parseFilter({ search: '' })).toBeNull();
  });
});

describe('eligibility, hero exceptions and copy limits', () => {
  it('flags Agent Coulson for Wolverine with Aggression without blocking it', () => {
    const deck = deckFor('wolverine', 'Aggression');
    const coulson = card('08011');
    expect(isAllowed(deck, coulson)).toBe(false);
    expect(filterPool(deck, NO_FILTER).map(found => found.id)).not.toContain('08011');
    expect(filterPool(deck, { ...NO_FILTER, scope: 'all' }).map(found => found.id)).toContain('08011');
    const added = setCopies(deck, coulson, 1);
    expect(added.cards['08011']).toBe(1);
    expect(validateDeck(added).join(' ')).toMatch(/Agent Coulson is Justice/);
  });

  it('lets Cyclops take X-Men allies from any aspect', () => {
    const deck = deckFor('cyclops', 'Justice');
    const eligible = filterPool(deck, { ...NO_FILTER, search: 't:ally' });
    expect(eligible.some(found => found.aspect === 'Aggression' && found.traits.some(trait => trait.toUpperCase() === 'X-MEN'))).toBe(true);
    expect(eligible.filter(found => found.aspect === 'Aggression').every(found => found.traits.some(trait => trait.toUpperCase() === 'X-MEN'))).toBe(true);
  });

  it('lets Cable take player side schemes from any aspect', () => {
    const deck = deckFor('cable', 'Justice');
    const schemes = DECK_POOL.filter(found => found.type === 'Player Side Scheme' && found.aspect !== 'Justice' && found.aspect !== BASIC);
    expect(schemes.length).toBeGreaterThan(0);
    for (const scheme of schemes) expect(isAllowed(deck, scheme)).toBe(true);
  });

  it("counts Gamora's off-aspect quota across the deck", () => {
    let deck = deckFor('gam', 'Justice');
    const extras = filterPool(deck, { ...NO_FILTER, search: 't:event -a:justice -a:basic' });
    expect(extras.length).toBeGreaterThan(3);
    for (const extra of extras.slice(0, 4)) deck = setCopies(deck, extra, 2);
    expect(validateDeck(deck).join(' ')).toMatch(/may use 6 cards from other aspects/);
  });

  it('asks Spider-Woman for balanced aspects', () => {
    let deck = deckFor('spider_woman', 'Justice', 'Protection');
    deck = setCopies(deck, card('01058'), 1);
    expect(validateDeck(deck).join(' ')).toMatch(/equal numbers/);
  });

  it('limits Warlock to one copy of each card', () => {
    const deck = deckFor('warlock', 'Justice', 'Protection', 'Leadership', 'Aggression');
    expect(copyLimit(deck, card('01087'))).toBe(1);
    expect(setCopies(deck, card('01087'), 3).cards['01087']).toBe(1);
  });

  it('covers every player aspect in the All scope', () => {
    expect(new Set(all('').map(found => found.aspect))).toEqual(new Set(EVERY_ASPECT));
  });
});
