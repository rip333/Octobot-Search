import importData from '@/data/marvelcdb-import.json';
import { CatalogCard, Hero, heroById } from '@/utils/cardCatalog';
import { IDENTITY_TYPES } from '@/utils/cardVocabulary';
import { Deck, DeckEntry, deckEntries } from './deck';

/**
 * The text `marvelcdb.com/deck/import` accepts, read from its public source on
 * 2026-12-16: the hero first, then every card including the hero's own, as
 * `3x Drop Kick (Phoenix)`. It takes the first card with that name in that pack.
 */
export interface MarvelCdbText {
  /** Empty until a hero is chosen, because the import refuses a deck without one. */
  text: string;
  /** Cards its import would mistake for another card, so the text leaves them out. */
  leftOut: DeckEntry[];
}

const PACK_BY_PREFIX = importData.packByPrefix as Record<string, string>;
const UNREACHABLE = new Set(importData.unreachable);

const withPack = ({ id, name }: CatalogCard) => `${name} (${PACK_BY_PREFIX[id.slice(0, 2)]})`;

/** MarvelCDB lists a hero's permanents with the deck, though they start in play. */
const heroEntries = (hero: Hero): DeckEntry[] =>
  [...hero.kit, ...hero.setAside.filter(card => !IDENTITY_TYPES.has(card.type) && card.aspect !== 'Encounter')]
    .map(card => ({ card, copies: card.copies }));

export const formatMarvelCdbText = (deck: Deck): MarvelCdbText => {
  const hero = deck.heroId ? heroById(deck.heroId) : null;
  const identity = hero?.setAside.find(card => card.type === 'Hero');
  if (!hero || !identity) return { text: '', leftOut: [] };

  const entries = [...heroEntries(hero), ...deckEntries(deck)];
  return {
    text: [
      withPack(identity),
      ...entries.filter(({ card }) => !UNREACHABLE.has(card.id)).map(({ card, copies }) => `${copies}x ${withPack(card)}`),
    ].join('\n'),
    leftOut: entries.filter(({ card }) => UNREACHABLE.has(card.id)),
  };
};
