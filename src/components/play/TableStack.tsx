import React from 'react';
import { Stack, Table, cardBack, isArtTurned, stackSize, topCard, visibleSide } from '@/play/table';
import { ownerLabel } from './ActionMenu';
import CardView from './CardView';
import { RIFFLE, Shuffle } from './useShuffles';
import { Point } from './useTableView';
import styles from './PlayArea.module.css';

const describeStack = (table: Table, stack: Stack): string => {
  const side = visibleSide(table, topCard(stack));
  const name = side ? `${side.name}${topCard(stack).open ? ', opened' : ''}` : `Face-down ${cardBack(table, topCard(stack))} card`;
  const size = `${stack.cards.length} ${stack.cards.length === 1 ? 'card' : 'cards'}`;
  // Starts with the words on the pile's badge, so speaking what is visible finds it.
  if (stack.role) return `${ownerLabel(stack.role.owner)} ${stack.role.kind} ${size}, ${name}`;
  return stack.cards.length > 1 ? `${name}, ${size}` : name;
};

interface TableStackProps {
  table: Table;
  stack: Stack;
  selected: boolean;
  /** Held long enough that the whole pile will move. */
  lifted: boolean;
  /** How far a drag has carried it, or `null` when it is not being dragged. */
  offset: Point | null;
  zIndex: number;
  zoom: number;
  shuffle?: Shuffle;
}

/** One card or pile on the table. `PlayArea` handles its presses and keys, and finds it by `data-stack`. */
const TableStack: React.FC<TableStackProps> = ({ table, stack, selected, lifted, offset, zIndex, zoom, shuffle }) => {
  const { width, height } = stackSize(table, stack);
  const card = <CardView side={visibleSide(table, topCard(stack))} back={cardBack(table, topCard(stack))} turned={isArtTurned(table, stack)} />;
  const x = stack.x + (offset?.x ?? 0) - width / 2;
  const y = stack.y + (offset?.y ?? 0) - height / 2;

  return (
    <div
      className={styles.stack}
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-label={describeStack(table, stack)}
      aria-pressed={selected}
      data-stack={stack.id}
      data-pile={stack.cards.length > 1 || undefined}
      data-dragged={offset !== null || undefined}
      data-lifted={lifted || undefined}
      data-shuffling={(shuffle && !shuffle.still) || undefined}
      style={{ width, height, transform: `translate(${x}px, ${y}px) rotate(${stack.rotation}deg)`, zIndex }}
    >
      {card}
      {shuffle && !shuffle.still && (
        // Every card copies the one on top, so a shuffle shows nothing that was hidden.
        <span key={shuffle.run} className={styles.riffle} data-riffle="">
          {Array.from({ length: RIFFLE.cards }, (_, index) => (
            <span
              key={index}
              data-half={index % 2 ? 'right' : 'left'}
              style={{ animationDuration: `${RIFFLE.flight}ms`, animationDelay: `${index * RIFFLE.stagger}ms` }}
            >{card}</span>
          ))}
        </span>
      )}
      {shuffle?.still && (
        <span
          className={styles.shuffled}
          // Upright and full size however the pile is turned or zoomed.
          style={{ transform: `translate(-50%, -50%) rotate(${-stack.rotation}deg) scale(${1 / zoom})` }}
        >Shuffled{shuffle.times > 1 && ` ×${shuffle.times}`}</span>
      )}
      {(stack.cards.length > 1 || stack.role) && (
        <span className={styles.count} style={{ transform: `rotate(${-stack.rotation}deg)` }}>
          {stack.cards.length}
        </span>
      )}
    </div>
  );
};

export default TableStack;
