import React, { useState } from 'react';
import { CardSide } from '@/play/table';
import { isLandscapeType } from '@/utils/cardImage';
import styles from './PlayArea.module.css';

/** One card face, or a plain back when `side` is null. Hidden cards never load their art. */
const CardView: React.FC<{ side: CardSide | null; lazy?: boolean }> = ({ side, lazy = false }) => {
  const [failed, setFailed] = useState<string | null>(null);
  if (!side) return <span className={styles.back} />;

  const orientation = isLandscapeType(side.type) ? 'landscape' : 'portrait';
  if (!side.image || failed === side.image) {
    return <span className={styles.missing} data-orientation={orientation}>{side.name}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the art route serves one size, and next/image would add wrappers to a transformed layer.
    <img
      className={styles.art}
      data-orientation={orientation}
      src={side.image}
      alt=""
      draggable={false}
      loading={lazy ? 'lazy' : 'eager'}
      onError={() => setFailed(side.image)}
    />
  );
};

export default CardView;
