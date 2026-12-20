import { pilesFromDeck } from '@/play/importCards';
import { CatalogCard, catalogCard } from '@/utils/cardCatalog';
import { Deck } from './deck';

/**
 * Opening-hand sampling. The draw pile comes from the same placement Play
 * uses (`pilesFromDeck`), so identities, permanents, Setup cards, extra decks,
 * obligations and nemesis cards stay out of it exactly as they do on the table.
 *
 * Evidence, 2026-12-20: the catalog and Cerebro fields this site reads carry no
 * hand size, and no hero-specific opening rules are modelled. Hand size is the
 * player's input, and every sample is a generic draw from the shuffled pile.
 */

/** One physical card: two copies of a card are two of these. */
export interface PhysicalCopy { key: string; card: CatalogCard }

export type Random = () => number;

export const drawPile = (deck: Deck): PhysicalCopy[] => {
  const { piles } = pilesFromDeck(deck);
  // Play lays out a list of one card face up rather than as a deck; for a draw, it is still the deck.
  const single = piles.length === 1 && piles[0].side === 'player' && !deck.heroId ? piles[0] : undefined;
  const pile = piles.find(({ deck: isDeck, side }) => isDeck && side === 'player') ?? single;
  const seen = new Map<string, number>();
  return (pile?.cards ?? []).flatMap(({ code }) => {
    const card = catalogCard(code.replace(/^official:/, ''));
    if (!card) return [];
    const copy = (seen.get(card.id) ?? 0) + 1;
    seen.set(card.id, copy);
    return [{ key: `${card.id}#${copy}`, card }];
  });
};

/** Fisher–Yates with an injectable source, so tests can fix the order. */
export const shuffle = <T>(items: readonly T[], random: Random = Math.random): T[] => {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
};

export interface Sample {
  hand: PhysicalCopy[];
  /** What is left to draw, top first. */
  library: PhysicalCopy[];
  /** How many replacements this sample has used: at most one. */
  mulligans: number;
  /** Cards that could not be drawn because the pile ran out. */
  short: number;
}

export const drawSample = (pile: readonly PhysicalCopy[], handSize: number, random: Random = Math.random): Sample => {
  const shuffled = shuffle(pile, random);
  const size = Math.max(0, Math.floor(handSize));
  return { hand: shuffled.slice(0, size), library: shuffled.slice(size), mulligans: 0, short: Math.max(0, size - shuffled.length) };
};

/**
 * Discards the chosen cards and draws as many from the remaining pile before
 * the discards go back, so a discarded copy is never drawn straight back. Then
 * the pile is shuffled. One replacement per sample.
 */
export const replaceCards = (sample: Sample, keys: readonly string[], random: Random = Math.random): Sample => {
  if (sample.mulligans >= 1) return sample;
  const chosen = new Set(keys);
  const discarded = sample.hand.filter(({ key }) => chosen.has(key));
  if (discarded.length === 0) return sample;
  const drawn = sample.library.slice(0, discarded.length);
  return {
    hand: [...sample.hand.filter(({ key }) => !chosen.has(key)), ...drawn],
    library: shuffle([...sample.library.slice(drawn.length), ...discarded], random),
    mulligans: sample.mulligans + 1,
    short: discarded.length - drawn.length,
  };
};

const choose = (n: number, k: number): number => {
  if (k < 0 || k > n) return 0;
  let result = 1;
  for (let index = 1; index <= Math.min(k, n - k); index += 1) result = (result * (n - Math.min(k, n - k) + index)) / index;
  return result;
};

export interface Odds { pile: number; hits: number; draws: number; chance: number | null }

/**
 * The chance of at least one hit among `draws` cards taken from `pile` cards
 * holding `hits`, without replacement. `null` when that many cannot be drawn.
 */
export const chanceOfAtLeastOne = (pile: number, hits: number, draws: number): Odds => {
  const valid = Number.isInteger(pile) && Number.isInteger(hits) && Number.isInteger(draws)
    && pile >= 0 && hits >= 0 && hits <= pile && draws >= 0 && draws <= pile;
  return { pile, hits, draws, chance: valid ? 1 - choose(pile - hits, draws) / choose(pile, draws) : null };
};

/** Counts each physical copy once, however many of the chosen cards or groups it matches. */
export const countHits = (pile: readonly PhysicalCopy[], matches: (card: CatalogCard) => boolean): number =>
  pile.filter(({ card }) => matches(card)).length;
