import { CatalogCard } from '@/utils/cardCatalog';
import { RESOURCE_NAMES, VARIABLE_COST, costFace } from './cardCues';

/** A card and how many copies count, weighted everywhere by copies. */
export interface CountedCard { card: CatalogCard; copies: number }

export type GroupBy = 'type' | 'cost' | 'aspect' | 'resource' | 'trait' | 'tag';

export const GROUP_BYS: ReadonlyArray<[GroupBy, string]> = [
  ['type', 'Type'], ['cost', 'Cost'], ['aspect', 'Aspect'], ['resource', 'Resource'], ['trait', 'Trait'], ['tag', 'Tag'],
];

export const NO_COST = 'No cost';
const NO_RESOURCE = 'No resource';
const NO_TRAIT = 'No traits';
export const UNTAGGED = 'Untagged';
const LAST = new Set([NO_COST, NO_RESOURCE, NO_TRAIT, UNTAGGED]);
const COST_ORDER = ['0', '1', '2', '3', '4', '5+', 'X', NO_COST];
const RESOURCE_ORDER = ['Physical', 'Mental', 'Energy', 'Wild', NO_RESOURCE];

export const costBucket = (cost: number | null): string =>
  (cost === null ? NO_COST : cost === VARIABLE_COST ? 'X' : cost >= 5 ? '5+' : costFace(cost));

/** The groups a card belongs to. A card with two traits, icons or tags sits in each. */
export const groupKeys = (card: CatalogCard, by: GroupBy, tags: Record<string, string[]> = {}): string[] => {
  switch (by) {
    case 'type': return [card.type];
    case 'cost': return [costBucket(card.cost)];
    case 'aspect': return [card.aspect];
    case 'resource': {
      const names = Array.from(new Set([...card.resources].flatMap(letter => RESOURCE_NAMES[letter] ?? [])));
      return names.length > 0 ? names : [NO_RESOURCE];
    }
    case 'trait': return card.traits.length > 0 ? Array.from(new Set(card.traits)) : [NO_TRAIT];
    case 'tag': return (tags[card.id]?.length ?? 0) > 0 ? tags[card.id] : [UNTAGGED];
  }
};

export interface Group<T extends CountedCard> { key: string; entries: T[]; copies: number }

const groupOrder = (by: GroupBy) => (a: string, b: string): number => {
  const order = by === 'cost' ? COST_ORDER : by === 'resource' ? RESOURCE_ORDER : null;
  if (order) return order.indexOf(a) - order.indexOf(b);
  return Number(LAST.has(a)) - Number(LAST.has(b)) || a.localeCompare(b);
};

/** Groups for a list; counts are per group, so a repeated card never inflates the deck's own total. */
export const groupEntries = <T extends CountedCard>(entries: T[], by: GroupBy, tags: Record<string, string[]> = {}): Array<Group<T>> => {
  const groups = new Map<string, T[]>();
  const sorted = [...entries].sort((a, b) => a.card.name.localeCompare(b.card.name) || a.card.id.localeCompare(b.card.id));
  for (const entry of sorted) {
    for (const key of groupKeys(entry.card, by, tags)) groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups].sort(([a], [b]) => groupOrder(by)(a, b))
    .map(([key, members]) => ({ key, entries: members, copies: members.reduce((sum, { copies }) => sum + copies, 0) }));
};

export interface Tally { key: string; count: number }

export interface Analysis {
  /** Copies counted. */
  copies: number;
  byCost: Tally[];
  /** Printed icons, so a double resource counts twice. */
  byResource: Tally[];
  byType: Tally[];
  byAspect: Tally[];
  byTrait: Tally[];
  /** Average printed numeric cost; X and no cost are counted apart, never as zero. */
  averageCost: { total: number; denominator: number; average: number | null };
  variableCost: number;
  noCost: number;
}

const tally = (entries: CountedCard[], by: GroupBy): Tally[] =>
  groupEntries(entries, by).map(({ key, copies }) => ({ key, count: copies }));

export const analyze = (entries: CountedCard[]): Analysis => {
  const copies = entries.reduce((sum, { copies: count }) => sum + count, 0);
  const numeric = entries.filter(({ card }) => card.cost !== null && card.cost !== VARIABLE_COST);
  const denominator = numeric.reduce((sum, { copies: count }) => sum + count, 0);
  const total = numeric.reduce((sum, { card, copies: count }) => sum + (card.cost as number) * count, 0);
  const costs = tally(entries, 'cost');

  return {
    copies,
    byCost: COST_ORDER.map(key => ({ key, count: costs.find(entry => entry.key === key)?.count ?? 0 })),
    byResource: Object.entries(RESOURCE_NAMES).map(([letter, key]) => ({
      key,
      count: entries.reduce((sum, { card, copies: count }) => sum + count * [...card.resources].filter(icon => icon === letter).length, 0),
    })),
    byType: tally(entries, 'type'),
    byAspect: tally(entries, 'aspect'),
    byTrait: tally(entries, 'trait').sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    averageCost: { total, denominator, average: denominator > 0 ? total / denominator : null },
    variableCost: entries.filter(({ card }) => card.cost === VARIABLE_COST).reduce((sum, { copies: count }) => sum + count, 0),
    noCost: entries.filter(({ card }) => card.cost === null).reduce((sum, { copies: count }) => sum + count, 0),
  };
};
