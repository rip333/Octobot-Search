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
  /** The row's own left and right edges. */
  left: number;
  right: number;
  /** Where the row's buttons start. */
  buttons: number;
  middle: number;
}

/** Where a row is on screen now, for the picture beside it. Card images crowd together, so theirs goes beside the whole panel if there is room. */
export const targetFor = (card: CatalogCard, row: Element): HoverTarget => {
  const { left, right, top, height } = row.getBoundingClientRect();
  const panel = row.closest('[data-preview-edge]')?.getBoundingClientRect();
  if (panel && panel.left >= LONG + GAP + EDGE) return { card, left: panel.left, right: panel.right, buttons: left, middle: top + height / 2 };
  const buttons = row.querySelector('[data-controls]')?.getBoundingClientRect().left ?? right;
  return { card, left, right, buttons, middle: top + height / 2 };
};

/**
 * Where the picture goes: beside the row when the screen has room, so it covers
 * neither the row nor its buttons; otherwise between the name and the buttons.
 */
const placeCard = (
  { left, right, buttons, middle }: HoverTarget, [width, height]: [number, number], screen: { width: number; height: number },
): { left: number; top: number; width: number; height: number } => {
  // A short window gets a smaller card, never a cropped or stretched one.
  const scale = Math.min(1, (screen.height - 2 * EDGE) / height);
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  const x = right + GAP + w <= screen.width - EDGE ? right + GAP
    : left - GAP - w >= EDGE ? left - GAP - w
      : Math.max(EDGE, buttons - GAP - w);
  const top = Math.max(EDGE, Math.min(middle - h / 2, screen.height - h - EDGE));
  return { left: x, top, width: w, height: h };
};

/**
 * The full card face for the row under the mouse or the keyboard. Decorative:
 * the row already names the card for screen readers.
 */
const HoverCard: React.FC<{ target: HoverTarget }> = ({ target }) => {
  const image = officialImageSource(target.card.image);
  if (!image) return null;
  const size: [number, number] = isLandscapeType(target.card.type) ? [LONG, SHORT] : [SHORT, LONG];
  const box = placeCard(target, size, { width: window.innerWidth, height: window.innerHeight });

  return (
    <div className={styles.hoverCard} style={box} aria-hidden="true" data-hover-card={target.card.id}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here. */}
      <img key={target.card.id} src={image} alt="" />
    </div>
  );
};

export default HoverCard;
