import { ASPECTS, CatalogCard, DECK_POOL, catalogCard, heroById } from '@/utils/cardCatalog';

/** A deck in progress. The hero's own cards are implied, never listed. */
export interface Deck {
  version: 1;
  heroId: string | null;
  /** Chosen by hand in older versions. Kept so those decks read back whole, but unused. */
  aspects: string[];
  /** Chosen card ID to copies. */
  cards: Record<string, number>;
}

export const EMPTY_DECK: Deck = { version: 1, heroId: null, aspects: [], cards: {} };

export const MIN_DECK_SIZE = 40;
export const MAX_DECK_SIZE = 50;
/** Every hero contributes 15 cards; a kit with more starts with the extra set aside. */
export const HERO_KIT_SIZE = 15;

export interface DeckEntry { card: CatalogCard; copies: number }

const totalCopies = (entries: DeckEntry[]) => entries.reduce((sum, entry) => sum + entry.copies, 0);

/** Heroes whose identity card allows at most one copy of each chosen card, checked against MarvelCDB on 2026-12-15. */
const SINGLETON_HEROES = new Set(['warlock']);

/** Chosen cards that still exist in the catalog. */
export const deckEntries = (deck: Deck): DeckEntry[] =>
  Object.entries(deck.cards).flatMap(([id, copies]) => {
    const card = catalogCard(id);
    return card && copies > 0 ? [{ card, copies }] : [];
  });

export const deckSize = (deck: Deck): number =>
  (deck.heroId ? HERO_KIT_SIZE : 0) + totalCopies(deckEntries(deck));

export const copyLimit = (deck: Deck, card: CatalogCard): number =>
  deck.heroId !== null && SINGLETON_HEROES.has(deck.heroId) ? 1 : card.limit ?? 0;

/** Deck size and copy limits, in plain language. Aspect rules are left to the player, and nothing here stops an export. */
export const validateDeck = (deck: Deck): string[] => {
  if (!deck.heroId) return ['Choose a hero.'];
  const problems: string[] = [];

  const size = deckSize(deck);
  if (size < MIN_DECK_SIZE) problems.push(`Add at least ${MIN_DECK_SIZE - size} more. A deck needs ${MIN_DECK_SIZE} cards.`);
  if (size > MAX_DECK_SIZE) problems.push(`Remove at least ${size - MAX_DECK_SIZE}. A deck holds up to ${MAX_DECK_SIZE} cards.`);

  for (const { card, copies } of deckEntries(deck)) {
    const limit = copyLimit(deck, card);
    if (copies > limit) problems.push(`${card.name}: ${copies} copies, but the limit is ${limit}.`);
  }
  return problems;
};

export const chooseHero = (deck: Deck, heroId: string | null): Deck => ({ ...deck, heroId });

const SELECTABLE = new Set(DECK_POOL.map(card => card.id));

/**
 * Whether a player may choose this card at all: hero kits, encounter cards and
 * reprint printings never are, whatever the screen shows.
 */
export const isSelectable = (card: CatalogCard): boolean => SELECTABLE.has(card.id);

/** Sets copies within the limit. A card that is not selectable can only go down. */
export const setCopies = (deck: Deck, card: CatalogCard, copies: number): Deck => {
  const { [card.id]: previous = 0, ...others } = deck.cards;
  const allowed = isSelectable(card) ? copyLimit(deck, card) : previous;
  const next = Math.max(0, Math.min(copies, allowed));
  return { ...deck, cards: next > 0 ? { ...others, [card.id]: next } : others };
};

/** Reads a deck the browser stored. Anything unrecognizable becomes an empty deck. */
export const parseDeck = (value: unknown): Deck => {
  if (typeof value !== 'object' || value === null) return EMPTY_DECK;
  const { version, heroId, aspects, cards } = value as Record<string, unknown>;
  if (version !== 1 || typeof cards !== 'object' || cards === null || !Array.isArray(aspects)) return EMPTY_DECK;

  return {
    version: 1,
    heroId: typeof heroId === 'string' && heroById(heroId) ? heroId : null,
    aspects: aspects.filter(aspect => (ASPECTS as readonly unknown[]).includes(aspect)),
    cards: Object.fromEntries(Object.entries(cards).filter(([id, copies]) =>
      catalogCard(id) !== null && Number.isInteger(copies) && copies > 0 && copies <= 9)),
  };
};
