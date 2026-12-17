import React, { useState } from 'react';
import { CardBack, CardSide } from '@/play/table';
import { isLandscapeType } from '@/utils/cardImage';
import styles from './PlayArea.module.css';

/** One card face, or its printed back when `side` is null. `turned` fits a sideways face in an upright frame. Hidden cards never load their art. */
const CardView: React.FC<{ side: CardSide | null; back?: CardBack; lazy?: boolean; turned?: boolean }> = ({ side, back = 'player', lazy = false, turned = false }) => {
  const [failed, setFailed] = useState<string | null>(null);
  if (!side) return <span className={styles.back} data-back={back} />;

  const orientation = (side.size ? side.size.width > side.size.height : isLandscapeType(side.type)) ? 'landscape' : 'portrait';
  if (!side.image || failed === side.image) {
    return <span className={styles.missing} data-orientation={orientation} data-turned={turned || undefined}>{side.name}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the art route serves one size, and next/image would add wrappers to a transformed layer.
    <img
      className={styles.art}
      data-orientation={orientation}
      data-turned={turned || undefined}
      src={side.image}
      alt=""
      draggable={false}
      loading={lazy ? 'lazy' : 'eager'}
      onError={() => setFailed(side.image)}
    />
  );
};

export default CardView;
