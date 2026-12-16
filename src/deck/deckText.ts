import { CatalogCard, catalogCardsNamed } from '@/utils/cardCatalog';
import { normalizeSearchText } from '@/utils/searchText';
import { Deck, DeckEntry, deckEntries } from './deck';

/**
 * The card-list text `play.marvelsimulator.com/decks` accepts: `3x Drop Kick`,
 * one card per line. The simulator asks for the hero separately and supplies
 * that hero's own cards, so neither is listed.
 */
export interface DeckText {
  text: string;
  /** Cards whose name several cards share, which the simulator may resolve wrongly. */
  ambiguous: DeckEntry[];
}

const byTypeThenName = (a: DeckEntry, b: DeckEntry) =>
  a.card.type.localeCompare(b.card.type) || a.card.name.localeCompare(b.card.name) || a.card.id.localeCompare(b.card.id);

export const formatDeckText = (deck: Deck): DeckText => {
  const entries = deckEntries(deck).sort(byTypeThenName);
  return {
    text: entries.map(({ card, copies }) => `${copies}x ${card.name}`).join('\n'),
    ambiguous: entries.filter(({ card }) => catalogCardsNamed(card.name).length > 1),
  };
};

export interface DecklistLine {
  copies: number;
  name: string;
  /** One match is certain, several need a choice, none is unknown. */
  matches: CatalogCard[];
}

const MAX_LINES = 200;
const LINE = /^(?:(\d{1,2})\s*[x×]?\s+)?(.+)$/i;

/** Matches a name exactly, then `Name (Subname)`. Never guesses between cards. */
const matchName = (name: string): CatalogCard[] => {
  const exact = catalogCardsNamed(name);
  if (exact.length > 0) return exact;

  const parts = name.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (!parts) return [];
  const subname = normalizeSearchText(parts[2]);
  return catalogCardsNamed(parts[1]).filter(card => normalizeSearchText(card.subname) === subname);
};

/** Reads a pasted decklist for the play area. Blank lines are skipped. */
export const parseDecklist = (text: string): DecklistLine[] =>
  text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean).slice(0, MAX_LINES).map(line => {
    const [, copies, name] = line.match(LINE) as RegExpMatchArray;
    return { copies: copies ? Number(copies) : 1, name, matches: matchName(name) };
  });
