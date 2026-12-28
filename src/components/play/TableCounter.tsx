import React from 'react';
import { COUNTER_TYPES, Counter, HEALTH, Table, counterKind, counterPosition } from '@/play/table';
import CounterToken from './CounterToken';
import { Point } from './useTableView';
import styles from './PlayArea.module.css';

interface TableCounterProps {
  table: Table;
  counter: Counter;
  /** How far a drag has carried it or its card, or `null` when neither is being dragged. */
  offset: Point | null;
  /** The layer of the topmost card. */
  cardLayers: number;
  onKeyDown: (event: React.KeyboardEvent) => void;
  onRaise: () => void;
  onEnlarge: () => void;
}

/** One counter, token or status card. `PlayArea` handles its drags and right-clicks, and finds it by `data-counter`. */
const TableCounter: React.FC<TableCounterProps> = ({ table, counter, offset, cardLayers, onKeyDown, onRaise, onEnlarge }) => {
  const position = counterPosition(table, counter);
  const kind = counterKind(counter);
  const shared = {
    className: styles.counter,
    tabIndex: 0,
    'aria-label': counter.label,
    'data-counter': counter.id,
    'data-kind': kind,
    onKeyDown,
    'data-dragged': offset !== null || undefined,
    // A status card reaches past its own card, so tokens stay on top of it.
    style: {
      zIndex: cardLayers + (kind === 'status' ? 2 : 3),
      transform: `translate(${position.x + (offset?.x ?? 0)}px, ${position.y + (offset?.y ?? 0)}px) translate(-50%, -50%)`,
    },
  };

  return counter.value === null ? (
    <div
      title={`${kind === 'status' ? 'Click to enlarge, drag' : 'Drag'} to move. Right-click, long-press or press Delete to remove`}
      {...(kind === 'status' ? { role: 'button', onClick: onEnlarge } : { role: 'group' })}
      {...shared}
    >
      <CounterToken {...counter} />
      {kind === 'general' && <span className={styles.counterName}>{counter.label}</span>}
    </div>
  ) : (
    <div
      role="spinbutton"
      aria-valuenow={counter.value}
      aria-valuemin={0}
      aria-valuemax={999}
      title={`Click to raise, right-click to lower, ${kind === 'health' ? 'type a number to set it, ' : ''}drag to move`}
      onClick={onRaise}
      {...shared}
    >
      <CounterToken {...counter} />
      {![...COUNTER_TYPES, HEALTH].includes(counter.label) && <span className={styles.counterName}>{counter.label}</span>}
    </div>
  );
};

export default TableCounter;
