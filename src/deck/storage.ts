import { readStored, writeStored } from '@/utils/browserStorage';
import { Deck, EMPTY_DECK, parseDeck } from './deck';

const DECK_KEY = 'octobot-deck';

export const loadDeck = (): Deck => {
  const stored = readStored(DECK_KEY);
  return stored === null ? EMPTY_DECK : parseDeck(stored);
};

export const saveDeck = (deck: Deck): boolean => writeStored(DECK_KEY, deck);
