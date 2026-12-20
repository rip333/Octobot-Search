import React from 'react';
import { aspectClassification } from '@/deck/cardCues';
import { CatalogCard } from '@/utils/cardCatalog';
import { CardArt, CostBadge, QuantityControl, ResourceIcons, SetMarkBadge, aspectStyle } from './CardBits';
import styles from './Deckbuilder.module.css';

export interface CardRowProps {
  card: CatalogCard;
  /** `pool` or `deck`, so the same card can be selected in either list. */
  list: string;
  copies: number;
  limit: number;
  /** Copies on the maybe board. */
  candidates?: number;
  /** A labeled problem with this card in this deck; aspect color alone never means one. */
  warning?: string | null;
  selected?: boolean;
  /** Fixed kit cards show their count and have no control. */
  fixed?: boolean;
  tags?: string[];
  /** Narrow lists: the warning sits under the name. */
  compact?: boolean;
  onPin: (card: CatalogCard) => void;
  onFocusCard?: (card: CatalogCard | null) => void;
  onPointerEnter?: (event: React.PointerEvent<HTMLLIElement>) => void;
  onPointerLeave?: () => void;
  onChange?: (copies: number) => void;
  onToggleMaybe?: () => void;
}

export const rowId = (list: string, id: string) => `${list}:${id}`;

const CardRow: React.FC<CardRowProps> = ({
  card, list, copies, limit, candidates = 0, warning, selected, fixed, tags = [], compact, onPin, onFocusCard, onPointerEnter, onPointerLeave, onChange, onToggleMaybe,
}) => (
  <li
    className={styles.cardRow}
    style={aspectStyle(card.aspect)}
    data-row={rowId(list, card.id)}
    data-aspect={card.aspect}
    data-selected={selected || undefined}
    data-warning={warning ? true : undefined}
    onPointerEnter={onPointerEnter}
    onPointerLeave={onPointerLeave}
  >
    <CardArt image={card.image} type={card.type} />
    <CostBadge cost={card.cost} />
    <button
      type="button"
      className={styles.name}
      onClick={() => onPin(card)}
      onFocus={() => onFocusCard?.(card)}
      onBlur={() => onFocusCard?.(null)}
    >
      <span className={styles.title}>
        {fixed && <span>{copies}x </span>}{card.name}{card.subname && <small> {card.subname}</small>}
      </span>
      <small className={styles.typeLine}>
        {aspectClassification(card.aspect)} {card.type}
        {tags.length > 0 && <span className={styles.tags}> · {tags.join(', ')}</span>}
      </small>
      {compact && warning && <small className={styles.warningText}>{warning}</small>}
    </button>
    <SetMarkBadge card={card} />
    <ResourceIcons resources={card.resources} />
    {!compact && warning && <span className={styles.warning} title={warning}>{warning}</span>}
    {onToggleMaybe && (
      <button
        type="button"
        className={styles.maybe}
        aria-pressed={candidates > 0}
        aria-label={candidates > 0 ? `Take ${card.name} off the maybe board` : `Put ${card.name} on the maybe board`}
        title="Maybe board (M)"
        onClick={onToggleMaybe}
      >
        <span aria-hidden="true">{candidates > 0 ? `?${candidates}` : '?'}</span>
      </button>
    )}
    {!fixed && onChange && <QuantityControl name={card.name} copies={copies} limit={limit} onChange={onChange} />}
  </li>
);

export default CardRow;
