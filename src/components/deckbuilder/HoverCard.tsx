import React from 'react';
import { CatalogCard } from '@/utils/cardCatalog';
import { isLandscapeType, officialImageSource } from '@/utils/cardImage';
import styles from './Deckbuilder.module.css';

const GAP = 12;
const EDGE = 8;
/** Card images are 710 by 1030, so a box of this shape has no empty edge. */
const SHORT = 280;
const LONG = Math.round((SHORT * 1030) / 710);

export interface HoverTarget {
  card: CatalogCard;
  /** Where the row's buttons start; the image sits to their left. */
  right: number;
  middle: number;
}

/**
 * The card under the mouse. Decorative: the row's name opens the full preview
 * for keyboard, touch and screen reader users.
 */
const HoverCard: React.FC<{ target: HoverTarget }> = ({ target: { card, right, middle } }) => {
  const image = officialImageSource(card.image);
  if (!image) return null;

  const [width, height] = isLandscapeType(card.type) ? [LONG, SHORT] : [SHORT, LONG];
  const left = Math.max(EDGE, right - GAP - width);
  const top = Math.max(EDGE, Math.min(middle - height / 2, window.innerHeight - height - EDGE));

  return (
    <div className={styles.hoverCard} style={{ left, top, width, height }} aria-hidden="true" data-hover-card={card.id}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here. */}
      <img key={card.id} src={image} alt="" />
    </div>
  );
};

export default HoverCard;
