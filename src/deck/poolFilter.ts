import cardText from '@/data/card-text.json';
import { CatalogCard, DECK_POOL } from '@/utils/cardCatalog';
import { normalizeSearchText, normalizedSearchTokens } from '@/utils/searchText';
import { aspectClassification, VARIABLE_COST } from './cardCues';
import { Deck, isAllowed } from './deck';

export type PoolScope = 'eligible' | 'all';
export type PoolSort = 'relevance' | 'name' | 'type' | 'cost' | 'aspect' | 'resource' | 'copies';

export interface PoolFilter {
  /** Words, "quoted phrases" and operators such as `t:ally` or `c<=2`. */
  search: string;
  /** Eligible: what the hero and chosen aspects allow. All: every player card. */
  scope: PoolScope;
  /** Any of these aspects, within the scope; empty means no further limit. */
  aspects: string[];
  /** Any of these card types; empty means every type. */
  types: string[];
  /** Any of these costs; `5` means five or more, `X` a printed X. */
  costs: string[];
  /** Any of these resource letters: p, m, e or w. */
  resources: string[];
  /** `in` (in the deck) and/or `out` (not in it); empty or both means either. */
  membership: string[];
  sort: PoolSort;
}

export const NO_FILTER: PoolFilter = {
  search: '', scope: 'eligible', aspects: [], types: [], costs: [], resources: [], membership: [], sort: 'relevance',
};

export const POOL_SORTS: ReadonlyArray<[PoolSort, string]> = [
  ['relevance', 'Best match'], ['name', 'Name'], ['type', 'Type'], ['cost', 'Cost'],
  ['aspect', 'Aspect'], ['resource', 'Resource'], ['copies', 'Copies in deck'],
];

const RULES = cardText as Record<string, string>;
/** Prepared once so typing stays quick. A leading space lets a rules term match only where a word starts. */
const SEARCHABLE = new Map(DECK_POOL.map(card => [card.id, {
  name: normalizeSearchText([card.name, card.subname, ...card.traits].join(' ')),
  text: ` ${normalizeSearchText(RULES[card.id] ?? '')}`,
  traits: card.traits.map(normalizeSearchText),
  type: normalizeSearchText(card.type),
}]));

export const POOL_TYPES = Array.from(new Set(DECK_POOL.map(card => card.type))).sort();

/** Who else the query can ask about. */
export interface PoolContext { deck: Deck; candidates?: Record<string, number> }

interface Operator { negate: boolean; test: (card: CatalogCard, context: PoolContext) => boolean }

export interface ParsedQuery {
  /** Plain words and phrases, matched by name, trait or rules text. */
  words: string[];
  /** Plain words and phrases a card must not match. */
  without: string[];
  operators: Operator[];
  /** Plain-language notes on parts of the search that were not understood. */
  hints: string[];
}

const RESOURCE_WORDS: Record<string, string> = { p: 'p', physical: 'p', m: 'm', mental: 'm', e: 'e', energy: 'e', w: 'w', wild: 'w' };
const ASPECT_WORDS = ['aggression', 'justice', 'leadership', 'protection', 'pool', 'basic'];
const COMPARE: Record<string, (a: number, b: number) => boolean> = {
  ':': (a, b) => a === b, '=': (a, b) => a === b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b,
};
const KEY_HELP = 't:, c:, r:, a:, trait:, text:, in:';

const searchable = (card: CatalogCard) => SEARCHABLE.get(card.id);
const named = (card: CatalogCard, term: string) => searchable(card)?.name.includes(term) ?? false;
const ruled = (card: CatalogCard, term: string) => searchable(card)?.text.includes(` ${term}`) ?? false;
const mentions = (card: CatalogCard, term: string) => named(card, term) || ruled(card, term);

/** One operator, or a hint explaining why it was ignored. */
const operatorFor = (key: string, op: string, raw: string): Omit<Operator, 'negate'> | string => {
  const values = raw.split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  const equality = op === ':' || op === '=';
  if (values.length === 0) return `${key}${op} needs a value.`;

  switch (key) {
    case 't': case 'type': {
      const wanted = values.map(normalizeSearchText);
      return { test: card => wanted.some(value => searchable(card)?.type.startsWith(value) ?? false) };
    }
    case 'c': case 'cost': {
      if (values.some(value => !/^(\d+|x)$/.test(value)) || (!equality && values.some(value => value === 'x'))) {
        return `${key}${op}${raw} is not a cost. Use a number, or ${key}:x for a printed X.`;
      }
      return {
        test: card => values.some(value => (value === 'x'
          ? card.cost === VARIABLE_COST
          : card.cost !== null && card.cost !== VARIABLE_COST && COMPARE[op](card.cost, Number(value)))),
      };
    }
    case 'r': case 'res': case 'resource': {
      if (!equality || values.some(value => !(value in RESOURCE_WORDS))) return `${key}${op}${raw}: use physical, mental, energy or wild.`;
      return { test: card => values.some(value => card.resources.includes(RESOURCE_WORDS[value])) };
    }
    case 'a': case 'aspect': {
      const wanted = values.map(value => value.replace(/^'/, ''));
      if (!equality || wanted.some(value => !ASPECT_WORDS.some(word => word.startsWith(value)))) {
        return `${key}${op}${raw}: use aggression, justice, leadership, protection, pool or basic.`;
      }
      return { test: card => wanted.some(value => aspectClassification(card.aspect).toLowerCase().startsWith(value)) };
    }
    case 'trait': {
      if (!equality) return `trait${op} only takes trait:name.`;
      const wanted = values.map(normalizeSearchText);
      return { test: card => wanted.some(value => searchable(card)?.traits.includes(value) ?? false) };
    }
    case 'text': {
      if (!equality) return `text${op} only takes text:"words".`;
      const phrase = normalizeSearchText(raw);
      return { test: card => ruled(card, phrase) };
    }
    case 'in': {
      if (!equality || values.some(value => value !== 'deck' && value !== 'maybe')) return `in${op}${raw}: use in:deck or in:maybe.`;
      return {
        test: (card, { deck, candidates }) => values.some(value =>
          (value === 'deck' ? (deck.cards[card.id] ?? 0) > 0 : (candidates?.[card.id] ?? 0) > 0)),
      };
    }
    default:
      return `"${key}${op}" is not a filter, so it is searched as text. Filters: ${KEY_HELP}`;
  }
};

/**
 * A key directly followed by an operator and a value is a filter; anything
 * else, punctuation included, stays ordinary search text.
 */
const TOKEN = /(-(?=[A-Za-z"]))?(?:([A-Za-z]+)(<=|>=|:|<|>|=)(?=\S))?(?:"([^"]*)("?)|(\S+))/g;

export const parseQuery = (search: string): ParsedQuery => {
  const parsed: ParsedQuery = { words: [], without: [], operators: [], hints: [] };
  for (const [, minus, key, op, quoted, closed, bare] of search.matchAll(TOKEN)) {
    const negate = minus === '-';
    const value = quoted ?? bare ?? '';
    if (quoted !== undefined && closed !== '"') parsed.hints.push('A quote is not closed, so the rest is one phrase.');

    if (key) {
      const operator = operatorFor(key.toLowerCase(), op, value);
      if (typeof operator !== 'string') {
        parsed.operators.push({ negate, ...operator });
        continue;
      }
      parsed.hints.push(operator);
      if (!operator.includes('searched as text')) continue;
    }

    const text = key ? `${key}${op}${value}` : value;
    const terms = quoted !== undefined && !key ? [normalizeSearchText(text)].filter(Boolean) : normalizedSearchTokens(text);
    (negate ? parsed.without : parsed.words).push(...terms);
  }
  parsed.words = Array.from(new Set(parsed.words));
  parsed.hints = Array.from(new Set(parsed.hints));
  return parsed;
};

const costRank = (card: CatalogCard): number =>
  (card.cost === null ? 1000 : card.cost === VARIABLE_COST ? 999 : card.cost);
const RESOURCE_ORDER = 'pmew';
const resourceRank = (card: CatalogCard): string =>
  (card.resources ? [...card.resources].map(letter => RESOURCE_ORDER.indexOf(letter)).sort().join('') : '9');

const byName = (a: CatalogCard, b: CatalogCard) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

export const sortCards = (cards: CatalogCard[], sort: PoolSort, deck: Deck): CatalogCard[] => {
  const key: Record<Exclude<PoolSort, 'relevance' | 'name'>, (a: CatalogCard, b: CatalogCard) => number> = {
    type: (a, b) => a.type.localeCompare(b.type),
    cost: (a, b) => costRank(a) - costRank(b),
    aspect: (a, b) => a.aspect.localeCompare(b.aspect),
    resource: (a, b) => resourceRank(a).localeCompare(resourceRank(b)),
    copies: (a, b) => (deck.cards[b.id] ?? 0) - (deck.cards[a.id] ?? 0),
  };
  if (sort === 'relevance' || sort === 'name') return [...cards].sort(byName);
  return [...cards].sort((a, b) => key[sort](a, b) || byName(a, b));
};

/**
 * Chips of one group are alternatives; groups, words and operators must all
 * hold. With the default sort, name and trait matches come before cards that
 * only mention the words in their rules.
 */
export const filterPool = (deck: Deck, filter: PoolFilter, candidates?: Record<string, number>): CatalogCard[] => {
  const { scope, aspects, types, costs, resources, membership, sort } = { ...NO_FILTER, ...filter };
  const { words, without, operators } = parseQuery(filter.search);
  const context: PoolContext = { deck, candidates };
  const chosenIn = membership.includes('in');
  const chosenOut = membership.includes('out');
  const costChip = (card: CatalogCard) => (card.cost === null ? '' : card.cost === VARIABLE_COST ? 'X' : String(Math.min(card.cost, 5)));

  const matches = DECK_POOL.filter(card =>
    (scope === 'all' || isAllowed(deck, card))
    && (aspects.length === 0 || aspects.includes(card.aspect))
    && (types.length === 0 || types.includes(card.type))
    && (costs.length === 0 || costs.includes(costChip(card)))
    && (resources.length === 0 || resources.some(resource => card.resources.includes(resource)))
    && (chosenIn === chosenOut || chosenIn === (deck.cards[card.id] ?? 0) > 0)
    && words.every(term => mentions(card, term))
    && !without.some(term => mentions(card, term))
    && operators.every(({ negate, test }) => test(card, context) !== negate),
  );

  const sorted = sortCards(matches, sort, deck);
  if (sort !== 'relevance') return sorted;
  const isNamed = (card: CatalogCard) => words.every(term => named(card, term));
  return [...sorted.filter(isNamed), ...sorted.filter(card => !isNamed(card))];
};

/** Whether anything narrows the list beyond the scope. */
export const isFiltered = (filter: PoolFilter): boolean =>
  filter.search.trim() !== '' || [filter.aspects, filter.types, filter.costs, filter.resources, filter.membership].some(list => list.length > 0);

const KEYS = Object.keys(NO_FILTER) as Array<keyof PoolFilter>;
const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');

/** Reads a stored filter, keeping only values this version understands. */
export const parseFilter = (value: unknown): PoolFilter | null => {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (!KEYS.every(key => key in record)) return null;
  const { search, scope, sort } = record;
  const lists = ['aspects', 'types', 'costs', 'resources', 'membership'] as const;
  if (typeof search !== 'string' || (scope !== 'eligible' && scope !== 'all')) return null;
  if (!POOL_SORTS.some(([key]) => key === sort) || !lists.every(key => isStringList(record[key]))) return null;
  return {
    search: search.slice(0, 200),
    scope,
    sort: sort as PoolSort,
    aspects: (record.aspects as string[]).filter(aspect => DECK_POOL.some(card => card.aspect === aspect)),
    types: (record.types as string[]).filter(type => POOL_TYPES.includes(type)),
    costs: (record.costs as string[]).filter(cost => ['0', '1', '2', '3', '4', '5', 'X'].includes(cost)),
    resources: (record.resources as string[]).filter(resource => 'pmew'.includes(resource) && resource.length === 1),
    membership: (record.membership as string[]).filter(member => member === 'in' || member === 'out'),
  };
};
