import { describe, expect, it } from 'vitest';
import { EMPTY_CARD_FILTERS } from './cardFilters';
import { filtersFromQuery, queryWithFilters } from './filterQuery';

const FACETS = {
  classifications: ['Player', 'Encounter', 'Justice'],
  types: ['Ally', 'Event'],
  traits: ['Avenger', 'X-Men'],
};
const DEFAULTS = EMPTY_CARD_FILTERS;

describe('filter query string', () => {
  it('round-trips a full selection', () => {
    const filters = { sortBy: 'cost' as const, classifications: ['Justice'], types: ['Ally', 'Event'], traits: ['X-Men'] };
    expect(filtersFromQuery(queryWithFilters({}, filters, 'id'), FACETS, 'id')).toEqual(filters);
  });

  it('omits defaults and keeps keys it does not own', () => {
    const route = { filter: 'si', type: 'abc', query: 'web', in: 'Justice', sort: 'cost' };
    expect(queryWithFilters(route, DEFAULTS, 'id')).toEqual({ filter: 'si', type: 'abc', query: 'web' });
  });

  it('writes the same URL whatever order values were chosen in', () => {
    const a = queryWithFilters({}, { ...DEFAULTS, types: ['Event', 'Ally'] }, 'id');
    const b = queryWithFilters({}, { ...DEFAULTS, types: ['Ally', 'Event'] }, 'id');
    expect(a).toEqual(b);
  });

  it('ignores unknown, repeated, and malformed values', () => {
    expect(filtersFromQuery({ sort: 'nonsense', in: 'Nope', kind: ['Ally', 'Ally', '<x>'], trait: '' }, FACETS, 'id'))
      .toEqual({ ...DEFAULTS, types: ['Ally'] });
    expect(filtersFromQuery({ sort: ['cost', 'name'] }, FACETS, 'id').sortBy).toBe('id');
  });

  it('never reads a dynamic route parameter as a filter', () => {
    expect(filtersFromQuery({ filter: 'type', type: 'Ally' }, FACETS, 'id')).toEqual(DEFAULTS);
  });

  it('keeps Player exclusive even when a hand-written URL pairs it', () => {
    expect(filtersFromQuery({ in: ['Encounter', 'Player'] }, FACETS, 'id').classifications).toEqual(['Player']);
  });

  it('defaults to relevance only for search, where an ID sort is explicit', () => {
    expect(filtersFromQuery({}, FACETS, 'relevance').sortBy).toBe('relevance');
    expect(filtersFromQuery({ sort: 'relevance' }, FACETS, 'id').sortBy).toBe('id');
    expect(queryWithFilters({}, DEFAULTS, 'relevance')).toEqual({ sort: 'id' });
  });
});
