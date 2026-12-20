import { Deck } from './deck';
import { loadActiveDeck } from './library';

/** The deck Play imports: the deckbuilder's active deck in this browser. */
export const loadDeck = (): Deck => loadActiveDeck();
