import {
  CardFacets,
  CardFilterState,
  CardSortKey,
  EMPTY_CARD_FILTERS,
  PLAYER_CLASSIFICATION,
  isCardSortKey,
} from './cardFilters';

/**
 * The query-string form of a result list's sort and filters.
 *
 * `/cards/[filter]/[type]` already owns `filter` and `type`, and `/search` owns
 * `query`, so these names deliberately avoid all three. Several values in one
 * group repeat the key: `?in=Justice&in=Basic`.
 */
const KEYS = { sort: 'sort', classifications: 'in', types: 'kind', traits: 'trait' } as const;

export type RouteQuery = Record<string, string | string[] | undefined>;

const valuesOf = (value: string | string[] | undefined): string[] => {
  if (value === undefined) return [];
  return Array.from(new Set(Array.isArray(value) ? value : [value]));
};

export const sortFromQuery = (query: RouteQuery): CardSortKey | null => {
  const value = query[KEYS.sort];
  return typeof value === 'string' && isCardSortKey(value) ? value : null;
};

/** Reads URL state, ignoring any value the current results cannot satisfy. */
export const filtersFromQuery = (
  query: RouteQuery,
  facets: CardFacets,
  defaultSort: CardSortKey,
): CardFilterState => {
  const known = (key: string, allowed: string[]) =>
    valuesOf(query[key]).filter(value => allowed.includes(value)).sort();

  const classifications = known(KEYS.classifications, facets.classifications);
  const sort = sortFromQuery(query);

  return {
    // Relevance means nothing without search text, so browse pages ignore it.
    sortBy: sort && (sort !== 'relevance' || defaultSort === 'relevance') ? sort : defaultSort,
    // `Player` is a negation and is only ever valid alone; see `toggleClassification`.
    classifications: classifications.includes(PLAYER_CLASSIFICATION)
      ? [PLAYER_CLASSIFICATION]
      : classifications,
    types: known(KEYS.types, facets.types),
    traits: known(KEYS.traits, facets.traits),
  };
};

/** Writes URL state: other keys are kept, defaults omitted, values sorted. */
export const queryWithFilters = (
  query: RouteQuery,
  filters: CardFilterState,
  defaultSort: CardSortKey,
): RouteQuery => {
  const owned = new Set<string>(Object.values(KEYS));
  const next: RouteQuery = Object.fromEntries(
    Object.entries(query).filter(([key, value]) => !owned.has(key) && value !== undefined),
  );

  if (filters.sortBy !== defaultSort) next[KEYS.sort] = filters.sortBy;
  if (filters.classifications.length > 0) next[KEYS.classifications] = [...filters.classifications].sort();
  if (filters.types.length > 0) next[KEYS.types] = [...filters.types].sort();
  if (filters.traits.length > 0) next[KEYS.traits] = [...filters.traits].sort();

  return next;
};

/** The search for every official card with this trait. Quoted, so a trait of several words is one term. */
export const traitSearch = (trait: string) => ({
  pathname: '/search',
  query: { query: /\s/.test(trait) ? `"${trait}"` : trait, [KEYS.traits]: trait },
});

export const clearedFilters = (sortBy: CardSortKey): CardFilterState => ({ ...EMPTY_CARD_FILTERS, sortBy });
