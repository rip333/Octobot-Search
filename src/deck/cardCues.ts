import { CatalogCard, Hero } from '@/utils/cardCatalog';
import { CARD_CLASSIFICATIONS } from '@/utils/cardVocabulary';

/**
 * The printed cues a player recognizes a card by: aspect color, cost, resource
 * icons and identity art. Pure, so every list and panel draws them the same way.
 */

/** The catalog spells the pink aspect `'Pool`; the shared vocabulary calls it `Pool`. */
export const aspectClassification = (aspect: string): string => (aspect === "'Pool" ? 'Pool' : aspect);

/** The aspect's printed color, or `null` for anything the vocabulary does not color. */
export const aspectColor = (aspect: string): string | null =>
  CARD_CLASSIFICATIONS.find(({ name }) => name === aspectClassification(aspect))?.color ?? null;

/**
 * MarvelCDB stores a printed X as -1, and no cost at all as an absent field
 * (the catalog's `null`). Zero is a real printed cost.
 */
export const VARIABLE_COST = -1;

export type PrintedCost = { kind: 'none' } | { kind: 'variable' } | { kind: 'fixed'; value: number };

export const printedCost = (cost: number | null): PrintedCost => {
  if (cost === null) return { kind: 'none' };
  if (cost === VARIABLE_COST) return { kind: 'variable' };
  return { kind: 'fixed', value: cost };
};

/** What the cost corner shows: the number, `X`, or nothing. */
export const costFace = (cost: number | null): string => {
  const printed = printedCost(cost);
  return printed.kind === 'fixed' ? String(printed.value) : printed.kind === 'variable' ? 'X' : '';
};

export const costName = (cost: number | null): string => {
  const printed = printedCost(cost);
  return printed.kind === 'fixed' ? `Cost ${printed.value}` : printed.kind === 'variable' ? 'Cost X' : 'No cost';
};

export const RESOURCE_NAMES: Readonly<Record<string, string>> = { p: 'Physical', m: 'Mental', e: 'Energy', w: 'Wild' };

/** One icon token per printed icon, in printed order, repeats included. */
export const resourceTokens = (resources: string): string =>
  [...resources].filter(letter => letter in RESOURCE_NAMES).map(letter => `{${letter}}`).join('');

export const resourceName = (resources: string): string => {
  const names = [...resources].flatMap(letter => RESOURCE_NAMES[letter] ?? []);
  return names.length === 0 ? 'No resources' : `Resources: ${names.join(', ')}`;
};

/** The hero side's art, from the cards set aside for play. */
export const identityImage = (hero: Hero): string | null =>
  hero.setAside.find(card => card.type === 'Hero')?.image ?? null;

/**
 * A product's printed set symbol and color. Only entries keyed to a set code
 * that a source verifies belong here: no guessing from names or reprint IDs.
 */
export interface SetMark { label: string; color: string | null }

/**
 * Empty on purpose. On 2026-12-20 the repository held no set symbols or set
 * colors, and deck-pool cards carry no set code (`CatalogCard.set` is null).
 * Add verified entries here; every view reads them through `setMarkFor`.
 */
export const SET_MARKS: Readonly<Record<string, SetMark>> = {};

export const setMarkFor = (card: CatalogCard, marks: Readonly<Record<string, SetMark>> = SET_MARKS): SetMark | null =>
  (card.set !== null && Object.hasOwn(marks, card.set) ? marks[card.set] : null);
