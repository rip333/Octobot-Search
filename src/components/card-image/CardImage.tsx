import React, { useState } from 'react';
import Image from 'next/image';
import styles from './CardImage.module.css';
import { ImageCard, cardImageSource, isLandscapeType } from '@/utils/cardImage';

interface CardImageProps {
  card: ImageCard;
  artificialId?: string;
  /** Renders the reverse face of a double-sided card when one exists. */
  showBack?: boolean;
  priority?: boolean;
}

/** Nearly every card's orientation is known from its type before render. */
const PORTRAIT = { width: 365, height: 515 };
const LANDSCAPE = { width: 515, height: 365 };

const CardImage: React.FC<CardImageProps> = ({ card, artificialId, showBack = false, priority = false }) => {
  // Remembering *which* URL failed rather than a bare flag means switching
  // printings retries the new image instead of inheriting the old failure.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // Which picture has arrived, so it is uncovered then and not before.
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const source = cardImageSource(card, artificialId, showBack);
  const failed = failedUrl === source;
  // A card that opens like a book can be wide whatever its type, and only its
  // image tells. The frame changes for such a card alone; others never shift.
  const [measured, setMeasured] = useState<{ source: string | null; landscape: boolean } | null>(null);
  const landscape = measured?.source === source ? measured.landscape : isLandscapeType(card.Type);
  const { width, height } = landscape ? LANDSCAPE : PORTRAIT;
  const orientation = landscape ? 'landscape' : 'portrait';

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
    <div className={styles.frame} data-orientation={orientation} data-loaded={loadedUrl === source || undefined}>
      <div className={styles.face}>
        <Image
          unoptimized
          className={styles.image}
          src={source}
          alt={card.Name}
          width={width}
          height={height}
          sizes={landscape ? '(max-width: 768px) 92vw, 515px' : '(max-width: 768px) 45vw, 365px'}
          priority={priority}
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
            setLoadedUrl(source);
            const isWide = naturalWidth > naturalHeight;
            if (naturalWidth > 0 && naturalHeight > 0 && isWide !== landscape) setMeasured({ source, landscape: isWide });
          }}
          onError={() => setFailedUrl(source)}
        />
      </div>
    </div>
  );
};

export default CardImage;
