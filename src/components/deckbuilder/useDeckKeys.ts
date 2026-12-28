import { useEffect, useRef } from 'react';
import { Deck, copyLimit } from '@/deck/deck';
import { Draft, setDeckCopies } from '@/deck/draft';
import { moveSelection, shortcutFor } from '@/deck/shortcuts';
import { catalogCard } from '@/utils/cardCatalog';
import { targetFor } from './HoverCard';
import { idOfKey, shownRow, useSelection } from './useSelection';

interface DeckKeysOptions {
  selection: ReturnType<typeof useSelection>;
  deck: Deck;
  /** The hero chooser is open: `first` for a deck with nothing in it, `change` over a deck. */
  chooser: 'first' | 'change' | null;
  edit: (change: (draft: Draft) => Draft) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSearch: () => void;
  /** Turns the page of the pool and returns the keys it now shows, or nothing when there is no such page. */
  turnPool: (by: 1 | -1) => string[] | null | undefined;
}

/** The deckbuilder's keyboard shortcuts. */
export const useDeckKeys = ({ selection, deck, chooser, edit, onUndo, onRedo, onSearch, turnPool }: DeckKeysOptions) => {
  const onKeyDown = (event: KeyboardEvent) => {
    // An empty deck opens on the chooser with its search focused; undo and redo still work there.
    const shortcut = shortcutFor(event, chooser === 'first');
    if (!shortcut || (chooser && !(chooser === 'first' && (shortcut.kind === 'undo' || shortcut.kind === 'redo')))) return;
    // Keys act on the row the player can see. A resize or an edit can move the selected one to another page.
    const chosenRow = selection.current && shownRow(selection.current);
    const chosen = chosenRow ? selection.current : null;
    const card = chosen ? catalogCard(idOfKey(chosen.key)) : null;
    const editable = card && chosen && (chosen.list === 'pool' || chosen.list === 'deck') ? card : null;
    const list = chosen?.list ?? 'pool';

    switch (shortcut.kind) {
      case 'focus-search':
        onSearch();
        break;
      case 'move': {
        // With nothing selected the list is the pool, whose keys are card IDs.
        const key = chosen
          ? moveSelection(selection.keysOf(list), chosen.key, shortcut.by)
          : idOfKey(document.querySelector<HTMLElement>(`[data-row^="${list}:"]`)?.dataset.row ?? '');
        if (!key) return;
        // A resting mouse must not keep its own picture over the one the keys now show.
        selection.closeExtras();
        selection.focusOn(list, key);
        break;
      }
      case 'page': {
        // The deck is one scrolling page, which the browser moves by itself.
        const lines = list === 'pool' ? turnPool(shortcut.by) : null;
        const first = lines?.find(key => selection.keysOf(list).includes(key));
        if (!first) return;
        selection.focusOn(list, first);
        break;
      }
      case 'set':
        if (!editable || shortcut.copies > copyLimit(deck, editable)) return;
        edit(draft => setDeckCopies(draft, editable, shortcut.copies));
        break;
      case 'adjust':
        if (!editable) return;
        edit(draft => setDeckCopies(draft, editable, (draft.deck.cards[editable.id] ?? 0) + shortcut.by));
        break;
      case 'preview':
        if (!card || !chosen || !chosenRow) return;
        selection.toggleHeld(chosen.list, targetFor(card, chosenRow));
        break;
      case 'dismiss':
        if (selection.openActions) selection.setOpenActions(null);
        else if (selection.preview) selection.hidePreview();
        else if (chosen) selection.deselect();
        else return;
        break;
      case 'undo':
        onUndo();
        break;
      case 'redo':
        onRedo();
        break;
    }
    event.preventDefault();
  };

  // One listener for the life of the page, always calling the handler of the last render.
  const handler = useRef(onKeyDown);
  useEffect(() => { handler.current = onKeyDown; });
  useEffect(() => {
    const down = (event: KeyboardEvent) => handler.current(event);
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
};
