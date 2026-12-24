import React from 'react';
import { CatalogCard } from '@/utils/cardCatalog';
import CardImage from '../card-image/CardImage';
import { rowId } from './CardRow';
import styles from './Deckbuilder.module.css';

interface CardTileProps {
  card: CatalogCard;
  copies: number;
  limit: number;
  selected: boolean;
  onSelect: () => void;
  onChange: (copies: number) => void;
}

/** One pool card as its full printed face: click adds a copy, right-click removes one. */
const CardTile: React.FC<CardTileProps> = ({ card, copies, limit, selected, onSelect, onChange }) => (
  <li className={styles.tile} data-row={rowId('pool', card.id)} data-selected={selected || undefined}>
    <button
      type="button"
      aria-label={`Add ${card.name}, ${copies} of ${limit} in deck`}
      onFocus={onSelect}
      // Never lowers a count that is already over the limit.
      onClick={() => { if (copies < limit) onChange(copies + 1); }}
      onContextMenu={event => {
        event.preventDefault();
        if (copies > 0) onChange(copies - 1);
      }}
    >
      <CardImage card={{ Id: card.image, Name: card.name, Type: card.type, Official: true, ImageUrl: '' }} />
      {copies > 0 && <span className={styles.tileCount} aria-hidden="true">{copies}/{limit}</span>}
    </button>
  </li>
);

export default CardTile;
