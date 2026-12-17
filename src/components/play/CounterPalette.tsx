import React from 'react';
import { ACCELERATION, COUNTER_TYPES, FIRST_PLAYER, HEALTH, STATUS_CARDS, startingValue } from '@/play/table';
import CounterToken from './CounterToken';
import styles from './PlayArea.module.css';

/** Every counter a player can add. Each button can also be dragged onto the table through its `data-new-counter`. */
const CounterPalette: React.FC<{ onAdd: (label: string) => void }> = ({ onAdd }) => (
  <section className={styles.palette} aria-label="Counters" title="Drag onto the table, or click to add to the selected card">
    {[...COUNTER_TYPES, ACCELERATION].map(name => (
      <button key={name} type="button" data-new-counter={name} aria-label={`Add ${name} counter`} onClick={() => onAdd(name)}>
        <CounterToken label={name} value={startingValue(name)} />
        {name}
      </button>
    ))}
    {[FIRST_PLAYER, HEALTH].map(name => (
      <button
        key={name} type="button" data-new-counter={name} data-small="" title={name}
        aria-label={name === HEALTH ? 'Add Health tracker' : 'Add First player token'} onClick={() => onAdd(name)}
      >
        <CounterToken label={name} value={startingValue(name)} />
      </button>
    ))}
    {STATUS_CARDS.map(name => (
      <button key={name} type="button" data-new-counter={name} data-status="" aria-label={`Add ${name} status card`} onClick={() => onAdd(name)}>
        <CounterToken label={name} value={null} />
      </button>
    ))}
  </section>
);

export default CounterPalette;
