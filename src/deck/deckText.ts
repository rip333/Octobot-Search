import { CatalogCard, HEROES, catalogCardsInPack, catalogCardsNamed } from '@/utils/cardCatalog';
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
/** Headings in a MarvelCDB text export. */
const HEADING = /^(allies|ally|events?|upgrades?|supports?|resources?|player side schemes?|side schemes?|permanents?)$/i;
const LINE = /^(?:(\d{1,2})\s*[x×]?\s+)?(.+)$/i;

/** Matches a name exactly, then `Name (Pack)` as MarvelCDB writes it, then `Name (Subname)`. Never guesses between cards. */
const matchName = (name: string): CatalogCard[] => {
  const exact = catalogCardsNamed(name);
  if (exact.length > 0) return exact;

  const parts = name.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (!parts) return [];
  const inPack = catalogCardsInPack(parts[1], parts[2]);
  if (inPack?.length) return inPack;
  const subname = normalizeSearchText(parts[2]);
  return catalogCardsNamed(parts[1]).filter(card => normalizeSearchText(card.subname) === subname);
};

/**
 * One pack can hold several cards with one name, such as the four versions of
 * Wakanda Forever!, and a MarvelCDB export then repeats the line once for each.
 */
const settleRepeats = (lines: DecklistLine[]): DecklistLine[] => lines.map(line => {
  const repeats = lines.filter(({ name }) => name === line.name);
  return line.matches.length > 1 && repeats.length === line.matches.length
    ? { ...line, matches: [line.matches[repeats.indexOf(line)]] }
    : line;
});

export interface Decklist {
  lines: DecklistLine[];
  /** The hero a MarvelCDB export names above its cards, when there is no doubt which. */
  heroId: string | null;
}

/** Several heroes share a name, so their own cards in the list settle which one it is. */
const heroNamed = (name: string, lines: DecklistLine[]): string | null => {
  const key = normalizeSearchText(name);
  const sets = new Set(lines.flatMap(({ matches }) => (matches.length === 1 ? matches[0].set ?? [] : [])));
  const heroes = HEROES.filter(hero => hero.setAside.some(card => card.type === 'Hero' && normalizeSearchText(card.name) === key));
  const found = heroes.length > 1 ? heroes.filter(({ id }) => sets.has(id)) : heroes;
  return found.length === 1 ? found[0].id : null;
};

/**
 * Reads a pasted decklist for the play area: plain `3x Drop Kick` lines, or a
 * MarvelCDB text export, whose title, hero, pack list and headings are not cards.
 */
export const readDecklist = (text: string): Decklist => {
  const rows = text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean).slice(0, MAX_LINES);
  const packs = rows.findIndex(row => /^packs:/i.test(row));
  const lines = settleRepeats(rows.slice(packs + 1).filter(row => !HEADING.test(row)).map(line => {
    const [, copies, name] = line.match(LINE) as RegExpMatchArray;
    return { copies: copies ? Number(copies) : 1, name, matches: matchName(name) };
  }));
  return { lines, heroId: packs > 0 ? heroNamed(rows[packs - 1], lines) : null };
};
