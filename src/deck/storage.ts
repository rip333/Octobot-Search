import { Deck, EMPTY_DECK, parseDeck } from './deck';

const DECK_KEY = 'octobot-deck';

/** Browser storage can be blocked or full; callers then simply start empty. */
export const readStored = (key: string): unknown => {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

/** Returns false when the browser refused to store it. */
export const writeStored = (key: string, value: unknown): boolean => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

export const loadDeck = (): Deck => {
  const stored = readStored(DECK_KEY);
  return stored === null ? EMPTY_DECK : parseDeck(stored);
};

export const saveDeck = (deck: Deck): boolean => writeStored(DECK_KEY, deck);
