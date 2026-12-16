import React from 'react';
import { CounterKind } from '@/play/table';
import styles from './PlayArea.module.css';

/** A counter's shape: circle for damage, triangle for threat, square for all purpose. Its name belongs to the parent. */
const CounterToken: React.FC<{ kind: CounterKind; value?: number }> = ({ kind, value }) => (
  <svg className={styles.token} data-shape={kind} viewBox="0 0 48 48" aria-hidden="true">
    {kind === 'damage' && <circle cx="24" cy="24" r="21" />}
    {kind === 'threat' && <path d="M24 4 45 43H3Z" />}
    {kind === 'general' && <rect x="5" y="5" width="38" height="38" rx="3" />}
    {value !== undefined && (
      <text x="24" y={kind === 'threat' ? 31 : 24} fontSize={kind === 'threat' && value > 99 ? 15 : 20}>{value}</text>
    )}
  </svg>
);

export default CounterToken;
