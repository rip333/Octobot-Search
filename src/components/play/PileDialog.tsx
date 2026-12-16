import React, { useEffect, useRef } from 'react';
import { Action, CARD_HEIGHT, CARD_WIDTH, Table } from '@/play/table';
import CardView from './CardView';
import styles from './PlayArea.module.css';

interface PileDialogProps {
  table: Table;
  stackId: string;
  /** The cards being looked at, top first, fixed when the dialog opened. */
  cardIds: string[];
  onAction: (action: Action) => void;
  onClose: () => void;
  seed: () => number;
}

/** Searches a pile, or shows its top cards. Cards leave the list as they leave the pile. */
const PileDialog: React.FC<PileDialogProps> = ({ table, stackId, cardIds, onAction, onClose, seed }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);

  const stack = table.stacks.find(({ id }) => id === stackId);
  const cards = cardIds.flatMap(id => stack?.cards.find(card => card.id === id) ?? []);
  const move = (cardId: string, to: Extract<Action, { type: 'moveCards' }>['to']) => onAction({ type: 'moveCards', cardIds: [cardId], to });

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="Cards in this pile" onClose={onClose} onKeyDown={event => event.stopPropagation()}>
      <div className={styles.dialogBar}>
        <strong>{cards.length} {cards.length === 1 ? 'card' : 'cards'}, top first</strong>
        {stack && stack.cards.length > 1 && (
          <button type="button" onClick={() => { onAction({ type: 'shuffle', stackId, seed: seed() }); dialog.current?.close(); }}>
            Shuffle and close
          </button>
        )}
        <button type="button" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <ul className={styles.pileList}>
        {cards.map(card => {
          const { front } = table.faces[card.code];
          return (
            <li key={card.id}>
              <CardView side={front} lazy />
              <span>{front.name}</span>
              <div role="group" aria-label={front.name}>
                <button type="button" onClick={() => move(card.id, { kind: 'hand', hand: table.activeHand })}>Hand</button>
                <button
                  type="button"
                  onClick={() => stack && move(card.id, { kind: 'table', x: stack.x + CARD_WIDTH * 0.6, y: stack.y + CARD_HEIGHT * 0.6, faceUp: true })}
                >Table</button>
                <button type="button" onClick={() => move(card.id, { kind: 'stack', stackId, place: 'top' })}>Top</button>
                <button type="button" onClick={() => move(card.id, { kind: 'stack', stackId, place: 'bottom' })}>Bottom</button>
                <button type="button" onClick={() => move(card.id, { kind: 'discard' })}>Discard</button>
              </div>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
};

export default PileDialog;
