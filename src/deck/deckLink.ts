import { catalogCard, heroById } from '@/utils/cardCatalog';
import type { RouteQuery } from '@/utils/filterQuery';
import { Deck, EMPTY_DECK, deckEntries, isSelectable } from './deck';

/** More than any legal deck, and it keeps a hostile address from growing the page. */
const MAX_LINK_CARDS = 100;
const ENTRY = /^(\d{5}[A-Z]?)(?:x([1-9]))?$/i;

/**
 * The page address that holds a whole deck: `/deckbuilder?hero=jubilee&cards=01088x2,01091`.
 * The hero's own cards are implied, as in the deck itself. The Tabletop Simulator
 * importer (octobot-tts/src/deck_importer) reads this format too, so change both together.
 */
export const deckLink = (deck: Deck): string => {
  const cards = deckEntries(deck)
    .filter(({ card }) => isSelectable(card))
    .sort((a, b) => a.card.id.localeCompare(b.card.id))
    .map(({ card, copies }) => (copies > 1 ? `${card.id}x${copies}` : card.id));
  const query = [
    ...(deck.heroId ? [`hero=${encodeURIComponent(deck.heroId)}`] : []),
    // Card numbers are digits and letters, so nothing here needs escaping.
    ...(cards.length > 0 ? [`cards=${cards.join(',')}`] : []),
  ].join('&');
  return query ? `/deckbuilder?${query}` : '/deckbuilder';
};

export interface LinkedDeck {
  deck: Deck;
  /** Heroes and cards in the address that this catalog does not offer, so they are left out. */
  unknown: number;
}

/** The deck an address holds, or `null` when it holds none. */
export const readDeckLink = ({ hero, cards }: RouteQuery): LinkedDeck | null => {
  const heroId = typeof hero === 'string' && heroById(hero) ? hero : null;
  let unknown = hero && !heroId ? 1 : 0;
  const counts: Record<string, number> = {};

  const entries = (typeof cards === 'string' ? cards : '').split(',').filter(Boolean).slice(0, MAX_LINK_CARDS);
  for (const entry of entries) {
    const [, id, copies] = entry.match(ENTRY) ?? [];
    const card = id ? catalogCard(id) : null;
    if (card && isSelectable(card)) counts[card.id] = Math.min(9, (counts[card.id] ?? 0) + Number(copies ?? 1));
    else unknown += 1;
  }
  if (!heroId && Object.keys(counts).length === 0) return null;
  return { deck: { ...EMPTY_DECK, heroId, cards: counts }, unknown };
};
