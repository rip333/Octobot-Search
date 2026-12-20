import { CatalogCard, catalogCard, heroById } from '@/utils/cardCatalog';
import { StoredRead, readStoredResult, writeStored } from '@/utils/browserStorage';
import { Analysis, CountedCard, analyze } from './analysis';
import { Deck, deckEntries, deckSize, parseDeck } from './deck';
import { Draft, EMPTY_DRAFT, parseDraft } from './draft';

/**
 * Every deck this browser keeps, with drafts, maybe boards, tags and
 * snapshots. The plain active deck is also mirrored to `octobot-deck`, which
 * older pages and Play read.
 */
export const LIBRARY_KEY = 'octobot-deck-library';
export const LEGACY_DECK_KEY = 'octobot-deck';
export const LIBRARY_VERSION = 1;
export const MAX_DECK_NAME = 60;

export interface Snapshot { id: string; name: string; createdAt: number; deck: Deck }

export interface LibraryDeck {
  id: string;
  name: string;
  updatedAt: number;
  draft: Draft;
  /** Immutable: never edited after it is taken. */
  snapshots: Snapshot[];
}

export interface Library { version: typeof LIBRARY_VERSION; activeId: string; decks: LibraryDeck[] }

export interface LoadedLibrary {
  library: Library;
  /** False when saving could destroy data this version could not read. */
  writable: boolean;
  /** Why saving is off, or what happened on load. */
  notice: string | null;
}

export const newId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const cleanDeckName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, MAX_DECK_NAME);

/** A name for a deck that has none: its hero, or a plain default. */
export const UNTITLED = 'Untitled deck';

export const defaultDeckName = (deck: Deck): string =>
  (deck.heroId && heroById(deck.heroId)?.label) || UNTITLED;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const parseSnapshot = (value: unknown): Snapshot | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || typeof value.createdAt !== 'number') return null;
  return { id: value.id, name: cleanDeckName(value.name) || 'Snapshot', createdAt: value.createdAt, deck: parseDeck(value.deck) };
};

const parseLibraryDeck = (value: unknown): LibraryDeck | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id || typeof value.name !== 'string') return null;
  const draft = parseDraft(value.draft);
  return {
    id: value.id,
    name: cleanDeckName(value.name) || defaultDeckName(draft.deck),
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0,
    draft,
    snapshots: (Array.isArray(value.snapshots) ? value.snapshots : []).flatMap(snapshot => parseSnapshot(snapshot) ?? []),
  };
};

/** `newer` when another version of this site wrote it; `null` when it is not a library at all. */
export const parseLibrary = (value: unknown): Library | 'newer' | null => {
  if (!isRecord(value) || typeof value.version !== 'number') return null;
  if (value.version > LIBRARY_VERSION) return 'newer';
  if (value.version !== LIBRARY_VERSION || !Array.isArray(value.decks)) return null;
  const decks: LibraryDeck[] = [];
  for (const item of value.decks) {
    const deck = parseLibraryDeck(item);
    if (deck && !decks.some(({ id }) => id === deck.id)) decks.push(deck);
  }
  if (decks.length === 0) return null;
  const activeId = typeof value.activeId === 'string' && decks.some(({ id }) => id === value.activeId) ? value.activeId : decks[0].id;
  return { version: LIBRARY_VERSION, activeId, decks };
};

export const libraryWith = (draft: Draft, now: number, id = newId('deck')): Library => ({
  version: LIBRARY_VERSION,
  activeId: id,
  decks: [{ id, name: defaultDeckName(draft.deck), updatedAt: now, draft, snapshots: [] }],
});

const legacyDeck = (read: StoredRead): Deck => parseDeck(read.status === 'found' ? read.value : null);

/**
 * Reads the library, migrating a v1 deck the first time. Nothing it cannot
 * read is ever overwritten: such a library opens read-only, from the old deck.
 */
export const loadLibrary = (
  read: (key: string) => StoredRead = readStoredResult, now = Date.now(), id?: string,
): LoadedLibrary => {
  const stored = read(LIBRARY_KEY);
  const legacy = read(LEGACY_DECK_KEY);
  const fromLegacy = () => libraryWith({ ...EMPTY_DRAFT, deck: legacyDeck(legacy) }, now, id);

  if (stored.status === 'missing') {
    // Migrate only a v1 deck, or nothing; an old deck this version cannot read stays as it is.
    const readable = legacy.status === 'missing'
      || (legacy.status === 'found' && (legacy.value === null || (isRecord(legacy.value) && legacy.value.version === 1)));
    if (readable) return { library: fromLegacy(), writable: true, notice: null };
    if (legacy.status !== 'blocked') {
      return { library: fromLegacy(), writable: false, notice: 'Your saved deck could not be read, so it is left untouched and nothing here is saved.' };
    }
  }
  if (stored.status === 'blocked') {
    return { library: fromLegacy(), writable: false, notice: 'This browser is blocking saved decks. Copy your deck before you leave.' };
  }
  const parsed = stored.status === 'found' ? parseLibrary(stored.value) : null;
  if (parsed && parsed !== 'newer') return { library: parsed, writable: true, notice: null };
  return {
    library: fromLegacy(),
    writable: false,
    notice: parsed === 'newer'
      ? 'Your saved decks come from a newer version of this page. Reload to use them; nothing here is saved meanwhile.'
      : 'Your saved decks could not be read, so they are left untouched and nothing here is saved.',
  };
};

export const activeDeck = (library: Library): LibraryDeck =>
  library.decks.find(({ id }) => id === library.activeId) ?? library.decks[0];

/** Writes the library, then the plain active deck for Play. True only when both were stored. */
export const saveLibrary = (library: Library): boolean =>
  writeStored(LIBRARY_KEY, library) && writeStored(LEGACY_DECK_KEY, activeDeck(library).draft.deck);

/** The plain deck Play imports: the active library deck, or the old single deck. */
export const loadActiveDeck = (read: (key: string) => StoredRead = readStoredResult): Deck => {
  const stored = read(LIBRARY_KEY);
  const parsed = stored.status === 'found' ? parseLibrary(stored.value) : null;
  return parsed && parsed !== 'newer' ? activeDeck(parsed).draft.deck : legacyDeck(read(LEGACY_DECK_KEY));
};

const copyDraft = (draft: Draft): Draft => JSON.parse(JSON.stringify(draft)) as Draft;

const replaceDeck = (library: Library, id: string, change: (deck: LibraryDeck) => LibraryDeck): Library =>
  ({ ...library, decks: library.decks.map(deck => (deck.id === id ? change(deck) : deck)) });

/** Saves the active deck's draft; an untitled deck takes its hero's name. Other decks are never written. */
export const updateActiveDraft = (library: Library, draft: Draft, now: number): Library =>
  (activeDeck(library).draft === draft ? library : replaceDeck(library, library.activeId, deck => ({
    ...deck, draft, updatedAt: now, name: deck.name === UNTITLED ? defaultDeckName(draft.deck) : deck.name,
  })));

/** A separate new deck; the current one is kept. */
export const createDeck = (library: Library, now: number, name = '', id = newId('deck')): Library => ({
  ...library,
  activeId: id,
  decks: [...library.decks, { id, name: cleanDeckName(name) || UNTITLED, updatedAt: now, draft: EMPTY_DRAFT, snapshots: [] }],
});

export const renameDeck = (library: Library, id: string, name: string, now: number): Library => {
  const clean = cleanDeckName(name);
  return clean ? replaceDeck(library, id, deck => ({ ...deck, name: clean, updatedAt: now })) : library;
};

export const duplicateDeck = (library: Library, sourceId: string, now: number, id = newId('deck')): Library => {
  const source = library.decks.find(deck => deck.id === sourceId);
  if (!source) return library;
  const copy: LibraryDeck = { id, name: cleanDeckName(`${source.name} copy`), updatedAt: now, draft: copyDraft(source.draft), snapshots: [] };
  return { ...library, activeId: id, decks: [...library.decks, copy] };
};

export const switchDeck = (library: Library, id: string): Library =>
  (library.decks.some(deck => deck.id === id) ? { ...library, activeId: id } : library);

/** The last deck cannot go: there is always one to build. */
export const deleteDeck = (library: Library, id: string): Library => {
  if (library.decks.length <= 1 || !library.decks.some(deck => deck.id === id)) return library;
  const decks = library.decks.filter(deck => deck.id !== id);
  return { ...library, decks, activeId: library.activeId === id ? decks[0].id : library.activeId };
};

export const takeSnapshot = (library: Library, name: string, now: number, id = newId('snap')): Library =>
  replaceDeck(library, library.activeId, deck => ({
    ...deck,
    snapshots: [...deck.snapshots, {
      id, name: cleanDeckName(name) || `Snapshot ${deck.snapshots.length + 1}`, createdAt: now, deck: copyDraft({ ...EMPTY_DRAFT, deck: deck.draft.deck }).deck,
    }],
  }));

export const deleteSnapshot = (library: Library, deckId: string, snapshotId: string): Library =>
  replaceDeck(library, deckId, deck => ({ ...deck, snapshots: deck.snapshots.filter(({ id }) => id !== snapshotId) }));

/** A snapshot comes back as a new deck, so nothing current is lost. */
export const restoreSnapshot = (library: Library, deckId: string, snapshotId: string, now: number, id = newId('deck')): Library => {
  const source = library.decks.find(deck => deck.id === deckId);
  const snapshot = source?.snapshots.find(({ id: snapId }) => snapId === snapshotId);
  if (!source || !snapshot) return library;
  const restored: LibraryDeck = {
    id, name: cleanDeckName(`${source.name}: ${snapshot.name}`), updatedAt: now,
    draft: { ...EMPTY_DRAFT, deck: copyDraft({ ...EMPTY_DRAFT, deck: snapshot.deck }).deck }, snapshots: [],
  };
  return { ...library, activeId: id, decks: [...library.decks, restored] };
};

export interface DeckSummary { id: string; name: string; heroId: string | null; aspects: string[]; size: number; updatedAt: number }

export const summarize = (deck: LibraryDeck): DeckSummary => ({
  id: deck.id, name: deck.name, heroId: deck.draft.deck.heroId, aspects: deck.draft.deck.aspects, size: deckSize(deck.draft.deck), updatedAt: deck.updatedAt,
});

/** The hero's fixed cards and the chosen ones, as Analysis counts them. */
export const countedCards = (deck: Deck, withKit = true): CountedCard[] => {
  const kit = withKit && deck.heroId ? heroById(deck.heroId)?.kit ?? [] : [];
  return [...kit.map(card => ({ card, copies: card.copies })), ...deckEntries(deck)];
};

export interface CardChange { card: CatalogCard; before: number; after: number }

export interface DeckDiff {
  hero: { before: string | null; after: string | null } | null;
  aspectsAdded: string[];
  aspectsRemoved: string[];
  /** Chosen cards whose copies differ, by canonical ID. */
  cards: CardChange[];
  /** The hero's own cards, which change only with the hero. */
  kit: CardChange[];
  before: Analysis;
  after: Analysis;
}

/** Copies by canonical card, so a reprint and its original are one card. */
const canonicalCounts = (entries: CountedCard[]): Map<string, CountedCard> => {
  const counts = new Map<string, CountedCard>();
  for (const { card, copies } of entries) {
    const canonical = catalogCard(card.id) ?? card;
    counts.set(canonical.id, { card: canonical, copies: copies + (counts.get(canonical.id)?.copies ?? 0) });
  }
  return counts;
};

const changes = (before: CountedCard[], after: CountedCard[]): CardChange[] => {
  const a = canonicalCounts(before);
  const b = canonicalCounts(after);
  return Array.from(new Set([...a.keys(), ...b.keys()])).flatMap(id => {
    const was = a.get(id)?.copies ?? 0;
    const now = b.get(id)?.copies ?? 0;
    const card = (b.get(id) ?? a.get(id))?.card;
    return card && was !== now ? [{ card, before: was, after: now }] : [];
  }).sort((x, y) => x.card.name.localeCompare(y.card.name) || x.card.id.localeCompare(y.card.id));
};

export const compareDecks = (before: Deck, after: Deck): DeckDiff => {
  const kit = (deck: Deck) => (deck.heroId ? heroById(deck.heroId)?.kit ?? [] : []).map(card => ({ card, copies: card.copies }));
  return {
    hero: before.heroId === after.heroId ? null : { before: before.heroId, after: after.heroId },
    aspectsAdded: after.aspects.filter(aspect => !before.aspects.includes(aspect)),
    aspectsRemoved: before.aspects.filter(aspect => !after.aspects.includes(aspect)),
    cards: changes(deckEntries(before), deckEntries(after)),
    kit: changes(kit(before), kit(after)),
    before: analyze(countedCards(before)),
    after: analyze(countedCards(after)),
  };
};
