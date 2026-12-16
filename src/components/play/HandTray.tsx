import React from 'react';
import { Action, MAX_HANDS, Table, canRemoveHand, findPile } from '@/play/table';
import CardView from './CardView';
import styles from './PlayArea.module.css';

interface HandTrayProps {
  table: Table;
  draggedCardId: string | null;
  onAction: (action: Action) => void;
  onSwitch: (hand: number) => void;
  onOpenCard: (cardId: string, element: HTMLElement) => void;
  onDraw: () => void;
  seed: () => number;
}

const HandTray: React.FC<HandTrayProps> = ({ table, draggedCardId, onAction, onSwitch, onOpenCard, onDraw, seed }) => {
  const { hands, activeHand } = table;
  const hasDeck = findPile(table, activeHand, 'deck') !== undefined;
  const hasDiscard = findPile(table, activeHand, 'discard') !== undefined;

  return (
    <section className={styles.tray} aria-label="Hands" data-hand-drop="">
      <div className={styles.trayBar}>
        <div role="group" aria-label="Choose a hand" className={styles.handTabs}>
          {hands.map((cards, hand) => (
            <button
              key={hand}
              type="button"
              data-hand-tab={hand}
              aria-pressed={hand === activeHand}
              onClick={() => onSwitch(hand)}
            >
              Hand {hand + 1} ({cards.length})
            </button>
          ))}
          {hands.length < MAX_HANDS && <button type="button" aria-label="Add a hand" onClick={() => onAction({ type: 'addHand' })}>+</button>}
          {canRemoveHand(table) && (
            <button type="button" aria-label={`Remove hand ${hands.length}`} onClick={() => onAction({ type: 'removeHand' })}>−</button>
          )}
        </div>
        {hasDeck && <button type="button" onClick={onDraw}>Draw a card</button>}
        {hasDiscard && (
          <button type="button" onClick={() => onAction({ type: 'reshuffle', owner: activeHand, seed: seed() })}>Shuffle discard into deck</button>
        )}
      </div>
      {hands[activeHand].length === 0
        ? <p className={styles.emptyHand}>Hand {activeHand + 1} is empty. Draw, or drag cards here.</p>
        : (
          <ul className={styles.hand} aria-label={`Hand ${activeHand + 1}`}>
            {hands[activeHand].map(card => {
              const { front } = table.faces[card.code];
              return (
                <li key={card.id} data-dragged={card.id === draggedCardId || undefined}>
                  <button
                    type="button"
                    data-hand-card={card.id}
                    aria-label={front.name}
                    aria-haspopup="dialog"
                    onClick={event => onOpenCard(card.id, event.currentTarget)}
                  >
                    <CardView side={front} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
};

export default HandTray;
