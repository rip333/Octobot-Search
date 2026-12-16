import { Card } from '@/models/Card';
import { normalizeSearchText, normalizeWithSource, normalizedSearchTokens } from './searchText';

/**
 * Deterministic relevance over cards Cerebro already returned. Pure: it decides
 * order and explanation only, never which cards match.
 */

export type MatchField = 'name' | 'subname' | 'trait' | 'rules';

/** Lower ranks first. */
const TIER = {
  exactName: 0,
  namePrefix: 1,
  name: 2,
  subname: 3,
  trait: 4,
  rules: 5,
  none: 6,
} as const;

export interface CardRelevance {
  tier: number;
  /** How many distinct search terms appear anywhere in the card's searched fields. */
  coverage: number;
  /** The highest-priority field that matched, or `null` when none did. */
  field: MatchField | null;
}

export type RelevanceScorer = (card: Card) => CardRelevance;

/** Prepares the search text once, then scores any number of cards against it. */
export const createRelevanceScorer = (searchText: string): RelevanceScorer => {
  const tokens = normalizedSearchTokens(searchText);
  const phrase = normalizeSearchText(searchText);
  const matchesAny = (text: string) => tokens.some(token => text.includes(token));

  return card => {
    if (tokens.length === 0) return { tier: TIER.none, coverage: 0, field: null };

    const name = normalizeSearchText(card.Name);
    const subname = normalizeSearchText(card.Subname ?? '');
    const traits = (card.Traits ?? []).map(normalizeSearchText);
    const rules = normalizeSearchText(card.Rules ?? '');
    const fields = [name, subname, ...traits, rules];
    const coverage = tokens.filter(token => fields.some(field => field.includes(token))).length;

    if (name === phrase) return { tier: TIER.exactName, coverage, field: 'name' };
    if (name.startsWith(phrase)) return { tier: TIER.namePrefix, coverage, field: 'name' };
    if (matchesAny(name)) return { tier: TIER.name, coverage, field: 'name' };
    if (matchesAny(subname)) return { tier: TIER.subname, coverage, field: 'subname' };
    if (traits.some(matchesAny)) return { tier: TIER.trait, coverage, field: 'trait' };
    if (matchesAny(rules)) return { tier: TIER.rules, coverage, field: 'rules' };
    return { tier: TIER.none, coverage, field: null };
  };
};

/** Negative when `a` should come first. Equal results need a caller's ID tie-break. */
export const compareRelevance = (a: CardRelevance, b: CardRelevance): number =>
  a.tier - b.tier || b.coverage - a.coverage;

export interface MatchExplanation {
  label: string;
  /** Plain text. May contain card icon tokens such as `{p}`, never HTML. */
  excerpt?: string;
}

/** Longest excerpt, not counting the ellipses. */
export const MAX_EXCERPT_CHARACTERS = 90;

/** Cuts a window around `start`, moving both ends inward to whole words. */
const excerptAround = (text: string, start: number): string => {
  if (text.length <= MAX_EXCERPT_CHARACTERS) return text;

  let from = Math.max(0, start - Math.floor(MAX_EXCERPT_CHARACTERS / 2));
  let to = Math.min(text.length, from + MAX_EXCERPT_CHARACTERS);
  from = Math.max(0, to - MAX_EXCERPT_CHARACTERS);

  if (from > 0) {
    const nextSpace = text.indexOf(' ', from);
    if (nextSpace !== -1 && nextSpace < start) from = nextSpace + 1;
  }
  if (to < text.length) {
    const lastSpace = text.lastIndexOf(' ', to);
    if (lastSpace > start) to = lastSpace;
  }

  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
};

/** Says briefly why a card matched, using its highest-priority matching field. */
export const createMatchExplainer = (searchText: string): ((card: Card) => MatchExplanation | null) => {
  const score = createRelevanceScorer(searchText);
  const tokens = normalizedSearchTokens(searchText);

  return card => {
    const { tier, field } = score(card);

    switch (field) {
      case 'name':
        return { label: tier === TIER.exactName ? 'Exact name' : 'Name match' };
      case 'subname':
        return { label: 'Subname', excerpt: excerptAround(card.Subname, 0) };
      case 'trait': {
        const matched = card.Traits.filter(trait => {
          const normalized = normalizeSearchText(trait);
          return tokens.some(token => normalized.includes(token));
        });
        return { label: 'Trait', excerpt: excerptAround(matched.join(', '), 0) };
      }
      case 'rules': {
        const rules = (card.Rules ?? '').replace(/\s+/g, ' ').trim();
        const { value, sourceIndexes } = normalizeWithSource(rules);
        const positions = tokens.map(token => value.indexOf(token)).filter(position => position !== -1);
        return { label: 'Rules', excerpt: excerptAround(rules, sourceIndexes[Math.min(...positions)]) };
      }
      default:
        return null;
    }
  };
};
