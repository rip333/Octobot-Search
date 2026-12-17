import React, { useEffect, useRef, useState } from 'react';
import { Action, CARD_HEIGHT, CARD_WIDTH, CardInstance, Destination, Table, freeSpot } from '@/play/table';
import sharedStyles from '@/styles/Shared.module.css';
import { normalizeSearchText, normalizedSearchTokens } from '@/utils/searchText';
import CardView from './CardView';
import styles from './PlayArea.module.css';

interface PileDialogProps {
  table: Table;
  /** The pile, or `null` for the trash. */
  stackId: string | null;
  /** The middle of the view, where a card from the trash goes. */
  center: { x: number; y: number };
  /** The cards being looked at, top first, fixed when the dialog opened. */
  cardIds: string[];
  onAction: (action: Action) => void;
  onClose: () => void;
  seed: () => number;
}

/**
 * Searches a pile or the trash, or shows a pile's top cards. A card shows its options once it is
 * selected. Cards leave the list as they leave the pile.
 */
const PileDialog: React.FC<PileDialogProps> = ({ table, stackId, center, cardIds, onAction, onClose, seed }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const count = useRef<HTMLElement>(null);
  const filter = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  /** The last move, for screen readers: a card put back in the pile changes little on screen. */
  const [note, setNote] = useState('');

  const stack = table.stacks.find(({ id }) => id === stackId);
  const source = stackId === null ? table.trash : stack?.cards ?? [];
  // The top few cards of a larger pile need no filter.
  const [isSearch] = useState(() => cardIds.length === source.length);

  useEffect(() => {
    dialog.current?.showModal();
    // Ready to type with a mouse; on a phone that would open the keyboard over the cards.
    const typing = window.matchMedia('(pointer: fine)').matches;
    ((typing && filter.current) || count.current)?.focus();
  }, []);

  const cards = source.filter(({ id }) => cardIds.includes(id)).reverse();
  const matches = (card: CardInstance, search: string) => {
    const { front, back, open } = table.faces[card.code];
    const words = normalizeSearchText([front, back, open].map(side => (side ? `${side.name} ${side.type}` : '')).join(' '));
    return normalizedSearchTokens(search).every(token => words.includes(token));
  };
  const shown = cards.filter(card => matches(card, text));
  const total = `${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`;

  const onFilter = (search: string) => {
    setText(search);
    setNote('');
    // A card out of sight must not stay selected.
    if (!cards.some(card => card.id === selected && matches(card, search))) setSelected(null);
    if (dialog.current) dialog.current.scrollTop = 0;
  };

  const move = (card: CardInstance, to: Destination, place: string) => {
    // The options go away, so focus moves on to the next card, or the one before the last.
    const index = shown.indexOf(card);
    const next = shown[index + 1] ?? shown[index - 1];
    const target = next && dialog.current?.querySelector<HTMLElement>(`[data-pile-card="${next.id}"]`);
    (target || count.current)?.focus();
    setSelected(null);
    setNote(`${table.faces[card.code].front.name} moved to ${place}.`);
    onAction({ type: 'moveCards', cardIds: [card.id], to });
  };

  const options: Array<[name: string, to: Destination, place: string]> = [
    ['Hand', { kind: 'hand', hand: table.activeHand }, 'your hand'],
    ['Table', {
      kind: 'table',
      ...(stack ? { x: stack.x + CARD_WIDTH * 0.6, y: stack.y + CARD_HEIGHT * 0.6 } : freeSpot(table.stacks, center.x, center.y)),
      faceUp: true,
    }, 'the table'],
    ...(stack ? [
      ['Top', { kind: 'stack', stackId: stack.id, place: 'top' }, 'the top'],
      ['Bottom', { kind: 'stack', stackId: stack.id, place: 'bottom' }, 'the bottom'],
    ] as Array<[string, Destination, string]> : []),
    ['Discard', { kind: 'discard' }, 'the discard pile'],
  ];

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label={stackId === null ? 'Trash' : 'Cards in this pile'} onClose={onClose} onKeyDown={event => event.stopPropagation()}>
      <div className={styles.dialogBar}>
        <strong ref={count} tabIndex={-1} role="status">
          {shown.length < cards.length ? `${shown.length} of ${total}` : total}, {stackId === null ? 'newest' : 'top'} first
          <span className={sharedStyles.visuallyHidden}>. {note}</span>
        </strong>
        {stack && stack.cards.length > 1 && (
          <button type="button" onClick={() => { onAction({ type: 'shuffle', stackId: stack.id, seed: seed() }); dialog.current?.close(); }}>
            Shuffle and close
          </button>
        )}
        <button type="button" onClick={() => dialog.current?.close()}>Close</button>
        {isSearch && (
          <label className={styles.pileFilter}>
            Filter by name or type
            <input ref={filter} type="search" autoComplete="off" value={text} onChange={event => onFilter(event.target.value)} />
          </label>
        )}
      </div>
      {shown.length === 0 && <p>{cards.length === 0 ? stackId === null ? 'The trash is empty.' : 'No cards left here.' : 'No cards match that filter.'}</p>}
      <ul className={styles.pileList}>
        {shown.map(card => {
          const { front } = table.faces[card.code];
          const isSelected = card.id === selected;
          return (
            <li key={card.id}>
              <button
                type="button"
                className={styles.pileCard}
                data-pile-card={card.id}
                aria-label={front.name}
                aria-pressed={isSelected}
                onClick={() => setSelected(isSelected ? null : card.id)}
              >
                <CardView side={front} lazy />
                <span>{front.name}</span>
              </button>
              {isSelected && (
                // Laid over the card, so opening it moves nothing.
                <div className={styles.pileOptions} role="group" aria-label={`Move ${front.name}`}>
                  {options.map(([name, to, place]) => <button key={name} type="button" onClick={() => move(card, to, place)}>{name}</button>)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </dialog>
  );
};

export default PileDialog;
