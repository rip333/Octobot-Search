import React from 'react';
import styles from './Deckbuilder.module.css';

export interface Chip {
  value: string;
  /** Read aloud, and shown unless `face` replaces it. */
  name: string;
  face?: React.ReactNode;
  /** Sets the chip's accent, such as an aspect color. */
  style?: React.CSSProperties;
}

/** A row of on/off choices. Any number may be on; none on means no limit. */
const Chips: React.FC<{ label: string; options: Chip[]; chosen: string[]; onToggle: (value: string) => void }> =
  ({ label, options, chosen, onToggle }) => (
    <div role="group" aria-label={`Filter by ${label.toLowerCase()}`} className={styles.chipRow}>
      <span aria-hidden="true">{label}</span>
      <div className={styles.chips}>
        {options.map(({ value, name, face, style }) => (
          <button key={value} type="button" style={style} data-accent={style ? true : undefined} aria-label={name} title={face ? name : undefined} aria-pressed={chosen.includes(value)} onClick={() => onToggle(value)}>
            {face ?? value}
          </button>
        ))}
      </div>
    </div>
  );

export default Chips;
