import { describe, expect, it } from 'vitest';
import { CatalogCard, catalogCard } from '@/utils/cardCatalog';
import { EMPTY_DECK, chooseHero } from './deck';
import {
  Draft, EMPTY_DRAFT, addTag, allTags, parseDraft, record, redo, removeTag, setDeckCopies, startHistory, undo,
} from './draft';

const card = (id: string) => catalogCard(id) as CatalogCard;
const nick = card('01084'); // Nick Fury, limit 1
const energy = card('01087'); // Haymaker, limit 3

describe('cards a player may not choose', () => {
  const backflip = catalogCard('01003') as CatalogCard; // Spider-Man's own kit card.

  it('never puts a hero kit card into the deck', () => {
    const draft = { ...EMPTY_DRAFT, deck: chooseHero(EMPTY_DECK, 'wolverine') };
    expect(setDeckCopies(draft, backflip, 2)).toBe(draft);
  });

  it('still lets a stored kit card go', () => {
    const draft = { ...EMPTY_DRAFT, deck: { ...EMPTY_DECK, cards: { '01003': 2 } } };
    expect(setDeckCopies(draft, backflip, 1).deck.cards['01003']).toBe(1);
    expect(setDeckCopies(draft, backflip, 3).deck.cards['01003']).toBe(2);
  });
});

describe('tags', () => {
  it('adds, dedupes, sorts and removes tags by card ID', () => {
    let draft = addTag(EMPTY_DRAFT, '01087', '  ramp ');
    draft = addTag(draft, '01087', 'Ramp');
    draft = addTag(draft, '01087', 'core');
    draft = addTag(draft, '01084', 'draw');
    expect(draft.tags['01087']).toEqual(['core', 'ramp']);
    expect(allTags(draft)).toEqual(['core', 'draw', 'ramp']);
    draft = removeTag(removeTag(draft, '01087', 'core'), '01087', 'ramp');
    expect(draft.tags['01087']).toBeUndefined();
    expect(addTag(EMPTY_DRAFT, '01087', '   ')).toBe(EMPTY_DRAFT);
  });
});

describe('stored drafts', () => {
  it('reads what it wrote, and drops unknown cards and bad values', () => {
    const draft = addTag(setDeckCopies({ ...EMPTY_DRAFT, candidates: { '01084': 1 }, deck: { ...chooseHero(EMPTY_DECK, 'spider_man'), aspects: ['Justice'] } }, energy, 2), '01087', 'ramp');
    expect(parseDraft(JSON.parse(JSON.stringify(draft)))).toEqual(draft);
    expect(parseDraft({ deck: draft.deck, candidates: { '99999': 1, '01087': 'two', '01084': 20 }, tags: { '99999': ['x'], '01087': [3, 'ok'] } }))
      .toEqual({ deck: draft.deck, candidates: {}, tags: { '01087': ['ok'] } });
    expect(parseDraft('nonsense')).toEqual(EMPTY_DRAFT);
  });
});

describe('undo and redo', () => {
  it('makes one step of each edit, skips no-ops and clears redo on a new edit', () => {
    let history = startHistory<Draft>(EMPTY_DRAFT);
    const three = (draft: Draft) => setDeckCopies(draft, energy, 3);
    history = record(history, three(history.present));
    history = record(history, setDeckCopies(history.present, energy, 1));
    history = record(history, setDeckCopies(history.present, energy, 1));
    expect(history.past).toHaveLength(2);
    history = undo(history);
    expect(history.present.deck.cards['01087']).toBe(3);
    history = redo(history);
    expect(history.present.deck.cards['01087']).toBe(1);
    history = undo(history);
    history = record(history, setDeckCopies(history.present, energy, 2));
    expect(history.future).toEqual([]);
    expect(redo(history)).toBe(history);
    expect(undo(startHistory(EMPTY_DRAFT)).present).toBe(EMPTY_DRAFT);
  });

  it('treats a hero change as one step', () => {
    let history = startHistory<Draft>(setDeckCopies(EMPTY_DRAFT, energy, 3));
    history = record(history, { ...history.present, deck: chooseHero(history.present.deck, 'warlock') });
    expect(undo(history).present.deck.heroId).toBeNull();
    expect(undo(history).present.deck.cards['01087']).toBe(3);
  });

  it('never returns a deck card with an unchanged count as a new draft', () => {
    const full = setDeckCopies(EMPTY_DRAFT, nick, 1);
    expect(setDeckCopies(full, nick, 3)).toBe(full);
  });
});
