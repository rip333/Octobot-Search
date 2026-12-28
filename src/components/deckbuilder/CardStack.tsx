import React from 'react';
import { CatalogCard } from '@/utils/cardCatalog';
import CardImage from '../card-image/CardImage';
import { PreviewSource, rowId, useHoverPreview } from './CardRow';
import { HoverTarget, targetFor } from './HoverCard';
import styles from './Deckbuilder.module.css';

/** Cards drawn in one stack. The count on the card covers anything beyond. */
const MAX_DRAWN = 4;

interface CardStackProps {
  card: CatalogCard;
  /** `deck` for chosen cards, `kit` for the hero's own. */
  list: string;
  copies: number;
  selected: boolean;
  onPreview: (target: HoverTarget | null, source: PreviewSource) => void;
  onSelect: () => void;
  /** Left out for the hero's own cards, which cannot change. */
  edit?: { limit: number; onChange: (copies: number) => void };
}

/** All copies of one card as a stack of printed faces: click adds a copy, right-click removes one. */
const CardStack: React.FC<CardStackProps> = ({ card, list, copies, selected, onPreview, onSelect, edit }) => {
  const hover = useHoverPreview(card, onPreview);
  const image = <CardImage card={{ Id: card.image, Name: card.name, Type: card.type, Official: true, ImageUrl: '' }} />;
  const over = edit !== undefined && copies > edit.limit;
  const label = edit ? `Add ${card.name}, ${copies} of ${edit.limit} in deck` : `${card.name}, ${copies} ${copies === 1 ? 'copy' : 'copies'}`;

  return (
    <li className={styles.stack} data-row={rowId(list, card.id)} data-selected={selected || undefined} {...hover}>
      <button
        type="button"
        className={styles.stackCard}
        aria-label={label}
        onFocus={event => {
          onSelect();
          // A click focuses too, and its picture would stay after the mouse left.
          if (event.currentTarget.matches(':focus-visible')) onPreview(targetFor(card, event.currentTarget), 'focus');
        }}
        onBlur={() => onPreview(null, 'focus')}
        onClick={event => {
          if (!edit) onPreview(targetFor(card, event.currentTarget), 'hold');
          // Never lowers a count that is already over the limit.
          else if (copies < edit.limit) edit.onChange(copies + 1);
        }}
        onContextMenu={edit && (event => {
          event.preventDefault();
          edit.onChange(copies - 1);
        })}
      >
        {Array.from({ length: Math.min(copies, MAX_DRAWN) - 1 }, (_, index) => index + 1).reverse().map(depth => (
          <span key={depth} className={styles.under} style={{ '--depth': depth } as React.CSSProperties} aria-hidden="true">{image}</span>
        ))}
        <span className={styles.top}>
          {image}
          {(copies > 1 || over) && (
            <span className={styles.stackCount} data-over={over || undefined} aria-hidden="true">{over ? `${copies}/${edit.limit}` : `×${copies}`}</span>
          )}
        </span>
      </button>
      {edit && <button type="button" className={styles.stackRemove} aria-label={`Remove one ${card.name}`} onClick={() => edit.onChange(copies - 1)}>−</button>}
    </li>
  );
};

export default CardStack;
