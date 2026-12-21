import { heroById } from '@/utils/cardCatalog';
import { StoredRead, readStoredResult, writeStored } from '@/utils/browserStorage';
import { Deck, parseDeck } from './deck';
import { Draft, EMPTY_DRAFT, parseDraft } from './draft';

/**
 * The deck this browser keeps, with its tags. The format has room for several
 * decks and their snapshots, but the page builds one: anything else stored is
 * read and written back unchanged. The plain active deck is also mirrored to
 * `octobot-deck`, which older pages and Play read.
 */
export const LIBRARY_KEY = 'octobot-deck-library';
export const LEGACY_DECK_KEY = 'octobot-deck';
export const LIBRARY_VERSION = 1;
const MAX_DECK_NAME = 60;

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
  /** True when what is stored is damaged, so the player may choose to delete it and start over. */
  resettable?: boolean;
  /** Why saving is off, or what happened on load. */
  notice: string | null;
}

const newId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const cleanDeckName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, MAX_DECK_NAME);

/** A name for a deck that has none: its hero, or a plain default. */
const UNTITLED = 'Untitled deck';

const defaultDeckName = (deck: Deck): string =>
  (deck.heroId && heroById(deck.heroId)?.label) || UNTITLED;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/**
 * True when everything stored in `raw` survives in `parsed`: every key, array
 * item and value. Parsing may add defaults, never drop or change data. Used to
 * open a deck this version cannot fully read as read-only, so the next save
 * cannot destroy it.
 */
export const keepsAll = (raw: unknown, parsed: unknown): boolean => {
  if (raw === undefined) return true;
  if (Array.isArray(raw)) {
    return Array.isArray(parsed) && raw.length === parsed.length && raw.every((item, index) => keepsAll(item, parsed[index]));
  }
  if (isRecord(raw)) {
    return isRecord(parsed) && Object.entries(raw).every(([key, value]) => keepsAll(value, parsed[key]));
  }
  return Object.is(raw, parsed);
};

/** A parsed value, and whether reading it lost anything that was stored. */
interface Read<T> { value: T; lossless: boolean }

const parseSnapshot = (value: unknown): Read<Snapshot> | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || typeof value.createdAt !== 'number') return null;
  const deck = parseDeck(value.deck);
  return {
    value: { id: value.id, name: cleanDeckName(value.name) || 'Snapshot', createdAt: value.createdAt, deck },
    lossless: keepsAll(value.deck, deck),
  };
};

const parseLibraryDeck = (value: unknown): Read<LibraryDeck> | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id || typeof value.name !== 'string') return null;
  const draft = parseDraft(value.draft);
  const stored = Array.isArray(value.snapshots) ? value.snapshots : [];
  const snapshots = stored.map(parseSnapshot);
  return {
    value: {
      id: value.id,
      name: cleanDeckName(value.name) || defaultDeckName(draft.deck),
      updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0,
      draft,
      snapshots: snapshots.flatMap(snapshot => (snapshot ? [snapshot.value] : [])),
    },
    lossless: keepsAll(value.draft, draft) && (value.snapshots === undefined || Array.isArray(value.snapshots))
      && snapshots.every(snapshot => snapshot?.lossless === true),
  };
};

/**
 * Reads a stored library. `newer` when another version of this site wrote it;
 * `null` when it is not a library at all. `lossless` is false when any deck,
 * snapshot or card in it could not be read whole.
 */
export const readLibrary = (value: unknown): Read<Library> | 'newer' | null => {
  if (!isRecord(value) || typeof value.version !== 'number') return null;
  if (value.version > LIBRARY_VERSION) return 'newer';
  if (value.version !== LIBRARY_VERSION || !Array.isArray(value.decks)) return null;
  const decks: LibraryDeck[] = [];
  let lossless = true;
  for (const item of value.decks) {
    const deck = parseLibraryDeck(item);
    if (deck && !decks.some(({ id }) => id === deck.value.id)) {
      decks.push(deck.value);
      lossless &&= deck.lossless;
    } else {
      lossless = false;
    }
  }
  if (decks.length === 0) return null;
  const activeId = typeof value.activeId === 'string' && decks.some(({ id }) => id === value.activeId) ? value.activeId : decks[0].id;
  return { value: { version: LIBRARY_VERSION, activeId, decks }, lossless };
};

export const parseLibrary = (value: unknown): Library | 'newer' | null => {
  const read = readLibrary(value);
  return read === null || read === 'newer' ? read : read.value;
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
    // Migrate only a v1 deck read whole, or nothing; an old deck this version cannot read stays as it is.
    const readable = legacy.status === 'missing'
      || (legacy.status === 'found' && (legacy.value === null
        || (isRecord(legacy.value) && legacy.value.version === 1 && keepsAll(legacy.value, legacyDeck(legacy)))));
    if (readable) return { library: fromLegacy(), writable: true, notice: null };
    if (legacy.status !== 'blocked') {
      return { library: fromLegacy(), writable: false, resettable: true, notice: NOT_READ };
    }
  }
  if (stored.status === 'blocked') {
    return { library: fromLegacy(), writable: false, notice: 'This browser is blocking the saved deck. Copy your deck before you leave.' };
  }
  const parsed = stored.status === 'found' ? readLibrary(stored.value) : null;
  if (parsed && parsed !== 'newer') {
    return parsed.lossless
      ? { library: parsed.value, writable: true, notice: null }
      : { library: parsed.value, writable: false, resettable: true, notice: PARTLY_READ };
  }
  if (parsed === 'newer') {
    return {
      library: fromLegacy(), writable: false,
      notice: 'Your saved deck comes from a newer version of this page. Reload to use it; nothing here is saved meanwhile.',
    };
  }
  return { library: fromLegacy(), writable: false, resettable: true, notice: NOT_READ };
};

export const PARTLY_READ = 'Some saved deck data could not be read by this version, so it is left exactly as stored and nothing '
  + 'here is saved or played. What could be read is shown. Copy what you need, then use Clear deck to delete the saved data and start over.';
const NOT_READ = 'Your saved deck could not be read, so it is left untouched and nothing here is saved. '
  + 'Use Clear deck to delete it and start over.';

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

/** Saves the open deck's draft. Any other stored deck is never changed. */
export const updateActiveDraft = (library: Library, draft: Draft, now: number): Library =>
  (activeDeck(library).draft === draft ? library : {
    ...library, decks: library.decks.map(deck => (deck.id === library.activeId ? { ...deck, draft, updatedAt: now } : deck)),
  });
