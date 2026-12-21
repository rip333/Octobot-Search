// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoredRead } from '@/utils/browserStorage';
import { CatalogCard, catalogCard } from '@/utils/cardCatalog';
import { EMPTY_DECK, chooseHero, setCopies } from './deck';
import { EMPTY_DRAFT, addTag, setDeckCopies } from './draft';
import {
  LEGACY_DECK_KEY, LIBRARY_KEY, PARTLY_READ, activeDeck, libraryWith, loadActiveDeck, loadLibrary, saveLibrary, updateActiveDraft,
} from './library';
import { loadDeck } from './storage';

const card = (id: string) => catalogCard(id) as CatalogCard;
const haymaker = card('01087');
const v1 = setCopies({ ...chooseHero(EMPTY_DECK, 'spider_man'), aspects: ['Justice'] }, haymaker, 2);
const reader = (values: Record<string, StoredRead>) => (key: string): StoredRead => values[key] ?? { status: 'missing' };
const found = (value: unknown): StoredRead => ({ status: 'found', value: JSON.parse(JSON.stringify(value)) });

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('loading the deck library', () => {
  it('migrates a populated v1 deck once and keeps the old key', () => {
    window.localStorage.setItem(LEGACY_DECK_KEY, JSON.stringify(v1));
    const first = loadLibrary(undefined, 1, 'deck-1');
    expect(first.writable).toBe(true);
    expect(activeDeck(first.library).draft.deck).toEqual(v1);
    expect(activeDeck(first.library).name).toBe('Spider-Man (Peter Parker)');
    expect(saveLibrary(first.library)).toBe(true);
    expect(JSON.parse(window.localStorage.getItem(LEGACY_DECK_KEY)!)).toEqual(v1);

    const again = loadLibrary(undefined, 2, 'deck-2');
    expect(again.library).toEqual(first.library);
  });

  it('opens a library read-only when one nested deck cannot be read, and leaves its bytes alone', () => {
    // Codex review of PR 16: a v2 deck inside a v1 library was rewritten as an empty deck on mount.
    const healthy = { id: 'a', name: 'Healthy', updatedAt: 1, draft: { ...EMPTY_DRAFT, deck: v1 }, snapshots: [] };
    const unreadable = { id: 'b', name: 'From the future', updatedAt: 1, draft: { deck: { version: 2, cards: { '01087': 2 }, aspects: [] } }, snapshots: [] };
    const raw = JSON.stringify({ version: 1, activeId: 'a', decks: [healthy, unreadable] });
    window.localStorage.setItem(LIBRARY_KEY, raw);

    const loaded = loadLibrary();
    expect(loaded.writable).toBe(false);
    expect(loaded.notice).toBe(PARTLY_READ);
    expect(activeDeck(loaded.library).draft.deck).toEqual(v1);
    expect(window.localStorage.getItem(LIBRARY_KEY)).toBe(raw);
  });

  it('opens read-only when a snapshot, a card or a whole deck would be dropped', () => {
    const base = { id: 'a', name: 'Deck', updatedAt: 1, draft: { ...EMPTY_DRAFT, deck: v1 }, snapshots: [] };
    const cases = [
      { ...base, snapshots: [{ id: 's', name: 'Kept', createdAt: 1, deck: v1 }, { id: 't', name: 'Bad', createdAt: 'yesterday', deck: v1 }] },
      { ...base, draft: { ...EMPTY_DRAFT, deck: { ...v1, cards: { ...v1.cards, '99999': 1 } } } },
      { ...base, draft: { ...EMPTY_DRAFT, candidates: { '01087': 1, '99999': 2 } } },
    ];
    for (const deck of cases) {
      expect(loadLibrary(reader({ [LIBRARY_KEY]: found({ version: 1, activeId: 'a', decks: [deck] }) })).writable).toBe(false);
    }
    const extra = { version: 1, activeId: 'a', decks: [base, 'not a deck'] };
    expect(loadLibrary(reader({ [LIBRARY_KEY]: found(extra) })).writable).toBe(false);
    expect(loadLibrary(reader({ [LIBRARY_KEY]: found({ version: 1, activeId: 'a', decks: [base] }) })).writable).toBe(true);
  });

  it('never migrates a v1 deck it cannot read whole', () => {
    const lossy = { ...v1, cards: { ...v1.cards, '99999': 1 } };
    window.localStorage.setItem(LEGACY_DECK_KEY, JSON.stringify(lossy));
    expect(loadLibrary().writable).toBe(false);
    expect(window.localStorage.getItem(LIBRARY_KEY)).toBeNull();
  });

  it('migrates the same v1 deck to the same library twice', () => {
    const legacy = reader({ [LEGACY_DECK_KEY]: found(v1) });
    expect(loadLibrary(legacy, 5, 'deck-1')).toEqual(loadLibrary(legacy, 5, 'deck-1'));
  });

  it('starts empty and writable when nothing is stored', () => {
    const loaded = loadLibrary(reader({}), 1, 'deck-1');
    expect(loaded).toEqual({ library: libraryWith(EMPTY_DRAFT, 1, 'deck-1'), writable: true, notice: null });
  });

  it('never overwrites a library it cannot read', () => {
    for (const stored of [{ status: 'unreadable' } as StoredRead, found({ version: 1, decks: 'x' })]) {
      const loaded = loadLibrary(reader({ [LIBRARY_KEY]: stored, [LEGACY_DECK_KEY]: found(v1) }), 1);
      expect(loaded.writable).toBe(false);
      expect(loaded.notice).toMatch(/could not be read/);
      expect(activeDeck(loaded.library).draft.deck).toEqual(v1);
    }
  });

  it('opens a newer version read-only', () => {
    const loaded = loadLibrary(reader({ [LIBRARY_KEY]: found({ version: 2, decks: [] }) }), 1);
    expect(loaded.writable).toBe(false);
    expect(loaded.notice).toMatch(/newer version/);
  });

  it('never migrates over an old deck it cannot read', () => {
    expect(loadLibrary(reader({ [LEGACY_DECK_KEY]: { status: 'unreadable' } }), 1).writable).toBe(false);
    expect(loadLibrary(reader({ [LEGACY_DECK_KEY]: found({ version: 9 }) }), 1).writable).toBe(false);
  });

  it('reports a browser that refuses to save', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(saveLibrary(libraryWith(EMPTY_DRAFT, 1, 'a'))).toBe(false);
  });

  it('gives Play the active deck', () => {
    const [first] = libraryWith({ ...EMPTY_DRAFT, deck: v1 }, 1, 'a').decks;
    const library = libraryWith(setDeckCopies(EMPTY_DRAFT, haymaker, 1), 2, 'b');
    saveLibrary({ ...library, decks: [first, ...library.decks] });
    expect(loadDeck()).toEqual(setCopies(EMPTY_DECK, haymaker, 1));
    saveLibrary({ ...library, activeId: 'a', decks: [first, ...library.decks] });
    expect(loadActiveDeck()).toEqual(v1);
    expect(loadDeck()).toEqual(v1);
  });

  it('round-trips a draft with tags and copies set aside earlier', () => {
    const draft = addTag({ ...EMPTY_DRAFT, deck: v1, candidates: { '01084': 1 } }, '01087', 'damage');
    const library = libraryWith(draft, 5, 'a');
    saveLibrary(library);
    expect(loadLibrary(undefined, 9).library).toEqual(library);
  });
});

describe('a library with more than one deck', () => {
  it('saves edits to the open deck and keeps everything else as stored', () => {
    const snapshots = [{ id: 's', name: 'Before', createdAt: 1, deck: v1 }];
    const open = { id: 'a', name: 'Mine', updatedAt: 1, draft: { ...EMPTY_DRAFT, deck: v1, candidates: { '01084': 1 } }, snapshots };
    const other = { id: 'b', name: 'Other', updatedAt: 1, draft: { ...EMPTY_DRAFT, candidates: { '01087': 2 } }, snapshots };
    window.localStorage.setItem(LIBRARY_KEY, JSON.stringify({ version: 1, activeId: 'a', decks: [open, other] }));

    const { library, writable } = loadLibrary();
    expect(writable).toBe(true);
    expect(updateActiveDraft(library, activeDeck(library).draft, 9)).toBe(library);
    expect(saveLibrary(updateActiveDraft(library, setDeckCopies(activeDeck(library).draft, haymaker, 3), 9))).toBe(true);
    expect(JSON.parse(window.localStorage.getItem(LIBRARY_KEY)!)).toEqual({
      version: 1, activeId: 'a', decks: [{ ...open, updatedAt: 9, draft: { ...open.draft, deck: setCopies(v1, haymaker, 3) } }, other],
    });
    expect(loadDeck()).toEqual(setCopies(v1, haymaker, 3));
  });
});
