import React, { useEffect, useRef, useState } from 'react';
import { aspectClassification, aspectColor, costFace, costName, printedCost, resourceName, resourceTokens, setMarkFor } from '@/deck/cardCues';
import { CatalogCard } from '@/utils/cardCatalog';
import { isLandscapeType, officialImageSource } from '@/utils/cardImage';
import CardRulesText from '../card-rules-text/CardRulesText';
import styles from './Deckbuilder.module.css';

/** Sets `--aspect` for an element's accent. Unknown aspects stay neutral. */
export const aspectStyle = (aspect: string): React.CSSProperties =>
  ({ '--aspect': aspectColor(aspect) ?? 'var(--color-rule)' }) as React.CSSProperties;

/** How far outside the view a row's art starts loading. */
const ART_MARGIN = '150px 0px';

/**
 * A small crop of the printed art. Lazy, with its box reserved so rows never
 * jump; if the image fails, the card's type stands in.
 */
export const CardArt: React.FC<{ image: string; type: string; size?: 'row' | 'identity' }> = ({ image, type, size = 'row' }) => {
  const [failed, setFailed] = useState(false);
  const [near, setNear] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const source = officialImageSource(image);

  // The browser's own lazy loading reaches thousands of pixels ahead, which is the whole page of rows.
  useEffect(() => {
    const element = box.current;
    if (!element || near) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      queueMicrotask(() => setNear(true));
      return undefined;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: ART_MARGIN });
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  return (
    <span ref={box} className={styles.art} data-size={size} data-landscape={isLandscapeType(type) || undefined} aria-hidden="true">
      {!near ? null : source && !failed
        // eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here.
        ? <img src={source} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} data-card-art={image} />
        : <span className={styles.artText}>{type}</span>}
    </span>
  );
};

/** The printed cost corner: a number, X, or an empty corner for no cost. */
export const CostBadge: React.FC<{ cost: number | null }> = ({ cost }) => (
  <span className={styles.cost} data-kind={printedCost(cost).kind} role="img" aria-label={costName(cost)} title={costName(cost)}>
    <span aria-hidden="true">{costFace(cost)}</span>
  </span>
);

/** Printed resource icons in order, repeats included. */
export const ResourceIcons: React.FC<{ resources: string }> = ({ resources }) => (resources
  ? (
    <span className={styles.resourceIcons} role="img" aria-label={resourceName(resources)} title={resourceName(resources)}>
      <CardRulesText text={resourceTokens(resources)} />
    </span>
  )
  : null);

export const AspectBadge: React.FC<{ aspect: string }> = ({ aspect }) => (
  <span className={styles.aspectBadge} style={aspectStyle(aspect)}>{aspectClassification(aspect)}</span>
);

/** A verified set symbol and color, when the mapping has one; nothing otherwise. */
export const SetMarkBadge: React.FC<{ card: CatalogCard }> = ({ card }) => {
  const mark = setMarkFor(card);
  if (!mark) return null;
  return <span className={styles.setMark} style={mark.color ? { borderColor: mark.color } : undefined}>{mark.label}</span>;
};

interface QuantityProps {
  name: string;
  copies: number;
  limit: number;
  onChange: (copies: number) => void;
}

/**
 * One control for both lists, 0 through the copy limit: a toggle for a limit
 * of one, a button per count up to three, and a stepper for anything unusual,
 * including a count already over the limit.
 */
export const QuantityControl: React.FC<QuantityProps> = ({ name, copies, limit, onChange }) => {
  if (limit === 1 && copies <= 1) {
    return (
      <button
        type="button"
        className={styles.quantityToggle}
        aria-pressed={copies === 1}
        aria-label={copies === 1 ? `Remove ${name}` : `Add ${name}`}
        onClick={() => onChange(copies === 1 ? 0 : 1)}
      >
        {copies === 1 ? '✓' : '+'}
      </button>
    );
  }
  if (limit >= 2 && limit <= 3 && copies <= limit) {
    return (
      <span role="group" aria-label={`Copies of ${name}`} className={styles.quantity}>
        {Array.from({ length: limit + 1 }, (_, count) => (
          <button key={count} type="button" aria-pressed={copies === count} aria-label={`${count} ${name}`} onClick={() => onChange(count)}>
            {count}
          </button>
        ))}
      </span>
    );
  }
  return (
    <span className={styles.stepper}>
      <button type="button" aria-label={`Remove one ${name}`} disabled={copies === 0} onClick={() => onChange(copies - 1)}>−</button>
      <span aria-label={`${copies} in deck`}>{copies}</span>
      <button type="button" aria-label={`Add one ${name}`} disabled={copies >= limit} onClick={() => onChange(copies + 1)}>+</button>
    </span>
  );
};
