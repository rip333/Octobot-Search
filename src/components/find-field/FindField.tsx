import React from 'react';
import styles from './FindField.module.css';

interface FindFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** How many items on the page match, or `null` while that is not known. */
  matchCount: number | null;
}

/** Narrows a page of collections by name as you type, and says how many are left. */
const FindField: React.FC<FindFieldProps> = ({ id, label, value, onChange, matchCount }) => (
  <div className={styles.find}>
    <label htmlFor={id}>{label}</label>
    <input id={id} type="search" autoComplete="off" maxLength={60} value={value} onChange={event => onChange(event.target.value)} />
    <p role="status">
      {value.trim() !== '' && matchCount !== null
        && (matchCount === 0 ? 'Nothing matches' : `${matchCount} ${matchCount === 1 ? 'match' : 'matches'}`)}
    </p>
  </div>
);

export default FindField;
