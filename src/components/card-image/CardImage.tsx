import React, { useState } from 'react';
import Image from 'next/image';
import { Card } from '../../models/Card';
import styles from './CardImage.module.css';
import { cardImageSource, isLandscapeType } from '@/utils/cardImage';

interface CardImageProps {
  card: Card;
  artificialId?: string;
  /** Renders the reverse face of a double-sided card when one exists. */
  showBack?: boolean;
  priority?: boolean;
}

/** Card stock comes in exactly two orientations; both are known before render. */
const PORTRAIT = { width: 365, height: 515 };
const LANDSCAPE = { width: 515, height: 365 };

const isLandscape = (card: Card): boolean => isLandscapeType(card.Type);

const CardImage: React.FC<CardImageProps> = ({ card, artificialId, showBack = false, priority = false }) => {
  // Remembering *which* URL failed rather than a bare flag means switching
  // printings retries the new image instead of inheriting the old failure.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const source = cardImageSource(card, artificialId, showBack);
  const failed = failedUrl === source;
  const { width, height } = isLandscape(card) ? LANDSCAPE : PORTRAIT;
  const orientation = isLandscape(card) ? 'landscape' : 'portrait';

  // Intrinsic dimensions are reserved either way, so a failed image does not
  // reflow everything below it.
  if (failed || !source) {
    return (
      <div className={styles.frame} data-orientation={orientation}>
        <div className={styles.fallback} role="img" aria-label={`${card.Name} (image unavailable)`}>
          <span>{card.Name}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.frame} data-orientation={orientation}>
      <Image
        unoptimized
        className={styles.image}
        src={source}
        alt={card.Name}
        width={width}
        height={height}
        sizes={isLandscape(card) ? '(max-width: 768px) 92vw, 515px' : '(max-width: 768px) 45vw, 365px'}
        priority={priority}
        onError={() => setFailedUrl(source)}
      />
    </div>
  );
};

export default CardImage;
