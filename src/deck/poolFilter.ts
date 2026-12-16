import cardText from '@/data/card-text.json';
import { CatalogCard, DECK_POOL } from '@/utils/cardCatalog';
import { normalizeSearchText, normalizedSearchTokens } from '@/utils/searchText';
import { Deck, isAllowed } from './deck';

export interface PoolFilter {
  /** Words or "quoted phrases", each found in the name, subname, traits or rules text. */
  search: string;
  /** Any of these aspects; empty means whatever the deck allows. */
  aspects: string[];
  /** Any of these card types; empty means every type. */
  types: string[];
  /** Any of these costs; `5` means five or more. */
  costs: string[];
  /** Any of these resource letters: p, m, e or w. */
  resources: string[];
}

export const NO_FILTER: PoolFilter = { search: '', aspects: [], types: [], costs: [], resources: [] };

const RULES = cardText as Record<string, string>;
/** Prepared once so typing stays quick. A leading space lets a rules term match only where a word starts. */
const SEARCHABLE = new Map(DECK_POOL.map(card => [card.id, {
  name: normalizeSearchText([card.name, card.subname, ...card.traits].join(' ')),
  text: ` ${normalizeSearchText(RULES[card.id] ?? '')}`,
}]));

export const POOL_TYPES = Array.from(new Set(DECK_POOL.map(card => card.type))).sort();

/** Cards that match by name or trait come before those that only mention the words in their rules. */
export const filterPool = (deck: Deck, { search, aspects, types, costs, resources }: PoolFilter): CatalogCard[] => {
  const terms = normalizedSearchTokens(search);
  const named = (card: CatalogCard, term: string) => SEARCHABLE.get(card.id)?.name.includes(term) ?? false;
  const ruled = (card: CatalogCard, term: string) => SEARCHABLE.get(card.id)?.text.includes(` ${term}`) ?? false;

  const matches = DECK_POOL.filter(card =>
    (aspects.length === 0 ? isAllowed(deck, card) : aspects.includes(card.aspect))
    && (types.length === 0 || types.includes(card.type))
    && (costs.length === 0 || (card.cost !== null && costs.includes(String(Math.min(card.cost, 5)))))
    && (resources.length === 0 || resources.some(resource => card.resources.includes(resource)))
    && terms.every(term => named(card, term) || ruled(card, term)),
  ).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

  const isNamed = (card: CatalogCard) => terms.every(term => named(card, term));
  return [...matches.filter(isNamed), ...matches.filter(card => !isNamed(card))];
};
