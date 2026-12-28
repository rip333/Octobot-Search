import React, { useSyncExternalStore } from 'react';
import { isMarathon, onStyleChange, setMarathon } from '@/utils/siteStyle';
import styles from './Footer.module.css';

/** Villain, the default, is `src/marathon.css`; Hero is the look without it. */
const StyleSwitch: React.FC = () => {
  const villain = useSyncExternalStore(onStyleChange, isMarathon, () => true);
  return (
    <div className={styles.switchRow}>
      <div role="group" aria-label="Site style" className={styles.switch}>
        <button type="button" aria-pressed={!villain} onClick={() => setMarathon(false)}>Hero</button>
        <button type="button" aria-pressed={villain} onClick={() => setMarathon(true)}>Villain</button>
      </div>
    </div>
  );
};

export default StyleSwitch;
