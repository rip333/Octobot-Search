import { ASPECTS, BASIC, CatalogCard, Hero, catalogCard, heroById } from '@/utils/cardCatalog';

/** A deck in progress. The hero's own cards are implied, never listed. */
export interface Deck {
  version: 1;
  heroId: string | null;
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

interface HeroRule {
  aspectCount?: number;
  equalAspects?: boolean;
  /** At most one copy of each chosen card. */
  singleton?: boolean;
  /** Cards allowed from aspects the player did not choose. */
  offAspect?: {
    allows: (card: CatalogCard) => boolean;
    describe: string;
    limit?: { count: (entries: DeckEntry[]) => number; max: number; unit: string };
  };
}

const hasTrait = (card: CatalogCard, ...traits: string[]) =>
  card.traits.some(trait => traits.includes(trait.toUpperCase()));
const totalCopies = (entries: DeckEntry[]) => entries.reduce((sum, entry) => sum + entry.copies, 0);

/** Deckbuilding text printed on identity cards, checked against MarvelCDB on 2026-12-15. */
const HERO_RULES: Record<string, HeroRule> = {
  spider_woman: { aspectCount: 2, equalAspects: true },
  warlock: { aspectCount: 4, equalAspects: true, singleton: true },
  gam: {
    offAspect: {
      allows: card => card.type === 'Event' && hasTrait(card, 'ATTACK', 'THWART'),
      describe: 'Attack and Thwart events',
      limit: { count: totalCopies, max: 6, unit: 'cards' },
    },
  },
  cyclops: { offAspect: { allows: card => card.type === 'Ally' && hasTrait(card, 'X-MEN'), describe: 'X-Men allies' } },
  cable: { offAspect: { allows: card => card.type === 'Player Side Scheme', describe: 'player side schemes' } },
  maria_hill: {
    offAspect: {
      allows: card => card.type === 'Support' && hasTrait(card, 'S.H.I.E.L.D.'),
      describe: 'S.H.I.E.L.D. supports',
      limit: { count: entries => entries.length, max: 3, unit: 'different cards' },
    },
  },
  wonder_man: {
    offAspect: {
      allows: card => card.type === 'Event' && card.resources.includes('e'),
      describe: 'events with an energy resource',
    },
  },
};

const ruleFor = (heroId: string | null): HeroRule => (heroId && HERO_RULES[heroId]) || {};

export const aspectCountFor = (heroId: string | null): number => ruleFor(heroId).aspectCount ?? 1;

/** Chosen cards that still exist in the catalog. */
export const deckEntries = (deck: Deck): DeckEntry[] =>
  Object.entries(deck.cards).flatMap(([id, copies]) => {
    const card = catalogCard(id);
    return card && copies > 0 ? [{ card, copies }] : [];
  });

export const deckSize = (deck: Deck): number =>
  (deck.heroId ? HERO_KIT_SIZE : 0) + totalCopies(deckEntries(deck));

export const copyLimit = (deck: Deck, card: CatalogCard): number =>
  ruleFor(deck.heroId).singleton ? 1 : card.limit ?? 0;

/** Whether the hero and chosen aspects permit this card at all. */
export const isAllowed = (deck: Deck, card: CatalogCard): boolean =>
  card.aspect === BASIC
  || deck.aspects.includes(card.aspect)
  || (ruleFor(deck.heroId).offAspect?.allows(card) ?? false);

/** Plain-language problems. Advice only: nothing here stops an export. */
export const validateDeck = (deck: Deck): string[] => {
  const hero: Hero | null = deck.heroId ? heroById(deck.heroId) : null;
  if (!hero) return ['Choose a hero.'];

  const rule = ruleFor(hero.id);
  const entries = deckEntries(deck);
  const problems: string[] = [];

  const needed = aspectCountFor(hero.id);
  if (deck.aspects.length !== needed) {
    problems.push(`${hero.label} needs ${needed} ${needed === 1 ? 'aspect' : 'aspects'}; ${deck.aspects.length} chosen.`);
  }

  const size = deckSize(deck);
  if (size < MIN_DECK_SIZE) problems.push(`Add at least ${MIN_DECK_SIZE - size} more. A deck needs ${MIN_DECK_SIZE} cards.`);
  if (size > MAX_DECK_SIZE) problems.push(`Remove at least ${size - MAX_DECK_SIZE}. A deck holds up to ${MAX_DECK_SIZE} cards.`);

  for (const { card, copies } of entries) {
    const limit = copyLimit(deck, card);
    if (copies > limit) problems.push(`${card.name}: ${copies} copies, but the limit is ${limit}.`);
  }

  const offAspect = entries.filter(({ card }) => card.aspect !== BASIC && !deck.aspects.includes(card.aspect));
  for (const { card } of offAspect) {
    if (!isAllowed(deck, card)) problems.push(`${card.name} is ${card.aspect}, which this deck does not use.`);
  }

  const limit = rule.offAspect?.limit;
  if (rule.offAspect && limit) {
    const used = limit.count(offAspect.filter(({ card }) => isAllowed(deck, card)));
    if (used > limit.max) {
      problems.push(`${hero.label} may use ${limit.max} ${limit.unit} from other aspects (${rule.offAspect.describe}); this deck has ${used}.`);
    }
  }

  if (rule.equalAspects && deck.aspects.length === needed) {
    const counts = deck.aspects.map(aspect => totalCopies(entries.filter(({ card }) => card.aspect === aspect)));
    if (new Set(counts).size > 1) {
      problems.push(`${hero.label} needs equal numbers from each aspect: ${deck.aspects.map((aspect, index) => `${aspect} ${counts[index]}`).join(', ')}.`);
    }
  }

  return problems;
};

export const chooseHero = (deck: Deck, heroId: string | null): Deck =>
  ({ ...deck, heroId, aspects: deck.aspects.slice(0, aspectCountFor(heroId)) });

/** Toggles an aspect; once the hero's count is full, the oldest choice makes room. */
export const toggleAspect = (deck: Deck, aspect: string): Deck => ({
  ...deck,
  aspects: deck.aspects.includes(aspect)
    ? deck.aspects.filter(chosen => chosen !== aspect)
    : [...deck.aspects, aspect].slice(-aspectCountFor(deck.heroId)),
});

export const setCopies = (deck: Deck, card: CatalogCard, copies: number): Deck => {
  const { [card.id]: _previous, ...others } = deck.cards;
  const next = Math.max(0, Math.min(copies, copyLimit(deck, card)));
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
