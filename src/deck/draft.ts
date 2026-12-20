import { CatalogCard, catalogCard } from '@/utils/cardCatalog';
import { Deck, EMPTY_DECK, copyLimit, parseDeck, setCopies } from './deck';

/**
 * Everything a player is working on for one deck. `deck` stays a plain Deck v1,
 * so export and Play never see candidates or tags.
 */
export interface Draft {
  deck: Deck;
  /** Maybe board: card ID to copies under consideration. Never counted in the deck. */
  candidates: Record<string, number>;
  /** Card ID to the player's own labels. */
  tags: Record<string, string[]>;
}

export const EMPTY_DRAFT: Draft = { deck: EMPTY_DECK, candidates: {}, tags: {} };

const MAX_COPIES = 9;
export const MAX_TAG_LENGTH = 24;

const withCount = (counts: Record<string, number>, id: string, copies: number): Record<string, number> => {
  const { [id]: _previous, ...others } = counts;
  return copies > 0 ? { ...others, [id]: Math.min(copies, MAX_COPIES) } : others;
};

export const setDeckCopies = (draft: Draft, card: CatalogCard, copies: number): Draft => {
  const deck = setCopies(draft.deck, card, copies);
  return deck.cards[card.id] === draft.deck.cards[card.id] ? draft : { ...draft, deck };
};

/** M on a row: consider one copy, or stop considering it. The deck is untouched. */
export const toggleCandidate = (draft: Draft, card: CatalogCard): Draft =>
  ({ ...draft, candidates: withCount(draft.candidates, card.id, draft.candidates[card.id] ? 0 : 1) });

export const setCandidateCopies = (draft: Draft, card: CatalogCard, copies: number): Draft =>
  ({ ...draft, candidates: withCount(draft.candidates, card.id, Math.max(0, Math.min(copies, copyLimit(draft.deck, card) || MAX_COPIES))) });

/** Moves as many considered copies as the limit allows; the rest stay considered. */
export const moveToDeck = (draft: Draft, card: CatalogCard): Draft => {
  const waiting = draft.candidates[card.id] ?? 0;
  const inDeck = draft.deck.cards[card.id] ?? 0;
  const moved = Math.max(0, Math.min(waiting, copyLimit(draft.deck, card) - inDeck));
  if (moved === 0) return draft;
  return {
    ...draft,
    deck: setCopies(draft.deck, card, inDeck + moved),
    candidates: withCount(draft.candidates, card.id, waiting - moved),
  };
};

/** Takes every copy out of the deck and onto the maybe board. */
export const moveToCandidates = (draft: Draft, card: CatalogCard): Draft => {
  const inDeck = draft.deck.cards[card.id] ?? 0;
  if (inDeck === 0) return draft;
  return {
    ...draft,
    deck: setCopies(draft.deck, card, 0),
    candidates: withCount(draft.candidates, card.id, (draft.candidates[card.id] ?? 0) + inDeck),
  };
};

export const cleanTag = (tag: string): string => tag.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH);

export const addTag = (draft: Draft, id: string, tag: string): Draft => {
  const clean = cleanTag(tag);
  const current = draft.tags[id] ?? [];
  if (!clean || current.some(existing => existing.toLowerCase() === clean.toLowerCase())) return draft;
  return { ...draft, tags: { ...draft.tags, [id]: [...current, clean].sort((a, b) => a.localeCompare(b)) } };
};

export const removeTag = (draft: Draft, id: string, tag: string): Draft => {
  const remaining = (draft.tags[id] ?? []).filter(existing => existing !== tag);
  const { [id]: _previous, ...others } = draft.tags;
  return { ...draft, tags: remaining.length > 0 ? { ...others, [id]: remaining } : others };
};

/** Every tag in use, in order. */
export const allTags = (draft: Draft): string[] =>
  Array.from(new Set(Object.values(draft.tags).flat())).sort((a, b) => a.localeCompare(b));

/** Reads a stored draft. Unknown cards and malformed values are dropped, never guessed. */
export const parseDraft = (value: unknown): Draft => {
  if (typeof value !== 'object' || value === null) return EMPTY_DRAFT;
  const { deck, candidates, tags } = value as Record<string, unknown>;
  const counts = typeof candidates === 'object' && candidates !== null ? candidates as Record<string, unknown> : {};
  const labels = typeof tags === 'object' && tags !== null ? tags as Record<string, unknown> : {};
  return {
    deck: parseDeck(deck),
    candidates: Object.fromEntries(Object.entries(counts).filter(([id, copies]) =>
      catalogCard(id) !== null && Number.isInteger(copies) && (copies as number) > 0 && (copies as number) <= MAX_COPIES)) as Record<string, number>,
    tags: Object.fromEntries(Object.entries(labels).flatMap(([id, list]) => {
      if (catalogCard(id) === null || !Array.isArray(list)) return [];
      const clean = Array.from(new Set(list.filter((tag): tag is string => typeof tag === 'string').map(cleanTag).filter(Boolean)));
      return clean.length > 0 ? [[id, clean]] : [];
    })),
  };
};

/** Undo and redo for one deck. Filters, focus and scroll live elsewhere and never enter it. */
export interface History<T> { past: T[]; present: T; future: T[] }

const MAX_UNDO = 200;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] });

/** One edit is one undo step. An edit that changes nothing adds none; a new edit clears redo. */
export const record = <T>(history: History<T>, next: T): History<T> =>
  (next === history.present ? history : { past: [...history.past, history.present].slice(-MAX_UNDO), present: next, future: [] });

export const undo = <T>(history: History<T>): History<T> => {
  if (history.past.length === 0) return history;
  return { past: history.past.slice(0, -1), present: history.past[history.past.length - 1], future: [history.present, ...history.future] };
};

export const redo = <T>(history: History<T>): History<T> => {
  if (history.future.length === 0) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
};
