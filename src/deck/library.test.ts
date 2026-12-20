// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoredRead } from '@/utils/browserStorage';
import { CatalogCard, catalogCard } from '@/utils/cardCatalog';
import { EMPTY_DECK, chooseHero, setCopies, toggleAspect } from './deck';
import { EMPTY_DRAFT, addTag, setCandidateCopies, setDeckCopies } from './draft';
import {
  LEGACY_DECK_KEY, LIBRARY_KEY, Library, activeDeck, compareDecks, createDeck, deleteDeck, duplicateDeck, libraryWith,
  loadActiveDeck, loadLibrary, renameDeck, restoreSnapshot, saveLibrary, switchDeck, takeSnapshot, updateActiveDraft,
} from './library';
import { loadDeck } from './storage';

const card = (id: string) => catalogCard(id) as CatalogCard;
const haymaker = card('01087');
const v1 = setCopies(toggleAspect(chooseHero(EMPTY_DECK, 'spider_man'), 'Justice'), haymaker, 2);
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
    let library = libraryWith({ ...EMPTY_DRAFT, deck: v1 }, 1, 'a');
    library = createDeck(library, 2, 'Second', 'b');
    library = updateActiveDraft(library, setDeckCopies(EMPTY_DRAFT, haymaker, 1), 3);
    saveLibrary(library);
    expect(loadDeck()).toEqual(setCopies(EMPTY_DECK, haymaker, 1));
    saveLibrary(switchDeck(library, 'a'));
    expect(loadActiveDeck()).toEqual(v1);
    expect(loadDeck()).toEqual(v1);
  });

  it('round-trips drafts with candidates and tags', () => {
    const draft = addTag(setCandidateCopies({ ...EMPTY_DRAFT, deck: v1 }, card('01084'), 1), '01087', 'damage');
    const library = libraryWith(draft, 5, 'a');
    saveLibrary(library);
    expect(loadLibrary(undefined, 9).library).toEqual(library);
  });
});

describe('managing decks', () => {
  const base = (): Library => libraryWith(addTag(setCandidateCopies({ ...EMPTY_DRAFT, deck: v1 }, card('01084'), 1), '01087', 'x'), 1, 'a');

  it('creates a separate deck instead of clearing the current one', () => {
    const library = createDeck(base(), 2, '', 'b');
    expect(library.decks).toHaveLength(2);
    expect(activeDeck(library).draft).toEqual(EMPTY_DRAFT);
    expect(library.decks[0].draft.deck).toEqual(v1);
  });

  it('duplicates with a deep copy of candidates and tags', () => {
    const library = duplicateDeck(base(), 'a', 2, 'b');
    const copy = activeDeck(library);
    expect(copy.name).toBe('Spider-Man (Peter Parker) copy');
    expect(copy.draft).toEqual(library.decks[0].draft);
    expect(copy.draft.tags).not.toBe(library.decks[0].draft.tags);
    expect(copy.draft.candidates).not.toBe(library.decks[0].draft.candidates);
  });

  it('names an untitled deck after its hero, and keeps a chosen name', () => {
    let library = createDeck(base(), 2, '', 'b');
    library = updateActiveDraft(library, { ...EMPTY_DRAFT, deck: chooseHero(EMPTY_DECK, 'warlock') }, 3);
    expect(activeDeck(library).name).toBe('Adam Warlock');
    library = renameDeck(library, 'b', 'Mine', 4);
    library = updateActiveDraft(library, { ...EMPTY_DRAFT, deck: chooseHero(EMPTY_DECK, 'spider_man') }, 5);
    expect(activeDeck(library).name).toBe('Mine');
  });

  it('keeps every snapshot: none is dropped to make room', () => {
    let library = base();
    for (let index = 0; index < 60; index += 1) library = takeSnapshot(library, '', index, `s${index}`);
    expect(activeDeck(library).snapshots).toHaveLength(60);
    expect(activeDeck(library).snapshots[0].id).toBe('s0');
  });

  it('allows identical names, and renames only non-blank', () => {
    let library = createDeck(base(), 2, 'Same', 'b');
    library = createDeck(library, 3, 'Same', 'c');
    expect(library.decks.filter(({ name }) => name === 'Same')).toHaveLength(2);
    expect(renameDeck(library, 'b', '   ', 4)).toBe(library);
    expect(renameDeck(library, 'b', 'Other', 4).decks[1].name).toBe('Other');
  });

  it('switches without writing either draft, and only updates the active one', () => {
    const library = createDeck(base(), 2, '', 'b');
    const switched = switchDeck(library, 'a');
    expect(switched.decks).toBe(library.decks);
    const updated = updateActiveDraft(switched, setDeckCopies(activeDeck(switched).draft, haymaker, 3), 9);
    expect(updated.decks[1]).toBe(library.decks[1]);
    expect(updated.decks[0].updatedAt).toBe(9);
    expect(switchDeck(library, 'missing')).toBe(library);
  });

  it('keeps the last deck', () => {
    const library = base();
    expect(deleteDeck(library, 'a')).toBe(library);
    expect(deleteDeck(createDeck(library, 2, '', 'b'), 'b').activeId).toBe('a');
  });
});

describe('snapshots and comparison', () => {
  it('keeps a snapshot unchanged when the draft changes', () => {
    let library = takeSnapshot(libraryWith({ ...EMPTY_DRAFT, deck: v1 }, 1, 'a'), 'Before', 2, 's1');
    library = updateActiveDraft(library, setDeckCopies(activeDeck(library).draft, haymaker, 3), 3);
    expect(activeDeck(library).snapshots[0].deck).toEqual(v1);
  });

  it('restores a snapshot as a new deck', () => {
    let library = takeSnapshot(libraryWith({ ...EMPTY_DRAFT, deck: v1 }, 1, 'a'), 'Before', 2, 's1');
    library = updateActiveDraft(library, setDeckCopies(activeDeck(library).draft, haymaker, 0), 3);
    library = restoreSnapshot(library, 'a', 's1', 4, 'b');
    expect(library.decks).toHaveLength(2);
    expect(activeDeck(library).draft.deck).toEqual(v1);
    expect(activeDeck(library).name).toBe('Spider-Man (Peter Parker): Before');
    expect(library.decks[0].draft.deck.cards['01087']).toBeUndefined();
  });

  it('shows nothing changed for the same deck', () => {
    const diff = compareDecks(v1, v1);
    expect(diff.cards).toEqual([]);
    expect(diff.kit).toEqual([]);
    expect(diff.hero).toBeNull();
  });

  it('counts one to three copies, and keeps same-title cards apart', () => {
    const hawkeyes = [card('01066'), card('04011')];
    const before = setCopies(v1, hawkeyes[0], 1);
    const after = setCopies(setCopies(before, haymaker, 3), hawkeyes[1], 1);
    const diff = compareDecks(before, after);
    expect(diff.cards.map(({ card: changed, before: was, after: now }) => [changed.id, was, now])).toEqual([['04011', 0, 1], ['01087', 2, 3]]);
    expect(diff.after.copies - diff.before.copies).toBe(2);
  });

  it('treats a reprint and its original as one card', () => {
    const original = { ...v1, cards: { '01066': 1 } };
    const reprint = { ...v1, cards: { '03012': 1 } };
    expect(compareDecks(original, reprint).cards).toEqual([]);
  });

  it('lists kit changes apart when the hero changes', () => {
    const diff = compareDecks(v1, chooseHero(v1, 'warlock'));
    expect(diff.hero).toEqual({ before: 'spider_man', after: 'warlock' });
    expect(diff.kit.some(({ before: was }) => was > 0)).toBe(true);
    expect(diff.kit.some(({ after: now }) => now > 0)).toBe(true);
    expect(diff.cards).toEqual([]);
  });
});
