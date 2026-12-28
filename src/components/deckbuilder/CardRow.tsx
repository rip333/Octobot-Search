import React, { useEffect, useRef } from 'react';
import { aspectClassification } from '@/deck/cardCues';
import { CatalogCard } from '@/utils/cardCatalog';
import { CardArt, CostBadge, QuantityControl, ResourceIcons, SetMarkBadge, aspectStyle } from './CardBits';
import { HoverTarget, targetFor } from './HoverCard';
import RowActions, { ActionsToggle, RowActionsProps } from './RowActions';
import styles from './Deckbuilder.module.css';

/** Long enough that crossing the list does not load every card on the way. */
const HOVER_DELAY_MS = 80;

/** How a row asks for its picture: the mouse, keyboard focus, or a click that keeps it. */
export type PreviewSource = 'hover' | 'focus' | 'hold';

export interface CardRowProps {
  card: CatalogCard;
  copies: number;
  limit: number;
  selected?: boolean;
  tags?: string[];
  onPreview: (target: HoverTarget | null, source: PreviewSource) => void;
  onSelect?: () => void;
  onChange?: (copies: number) => void;
  actions?: RowActionsProps;
}

/** Names a card in `pool`, `deck` or `kit`, so the same card can be selected in each. */
export const rowId = (list: string, id: string) => `${list}:${id}`;

/** Shows a card's picture while the mouse rests on it. */
export const useHoverPreview = (card: CatalogCard, onPreview: CardRowProps['onPreview']) => {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return {
    // Mouse only: a tap also enters the row, and would leave the picture stuck there.
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const element = event.currentTarget;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => onPreview(targetFor(card, element), 'hover'), HOVER_DELAY_MS);
    },
    onPointerLeave: (event: React.PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      window.clearTimeout(timer.current);
      onPreview(null, 'hover');
    },
  };
};

const CardRow: React.FC<CardRowProps> = ({
  card, copies, limit, selected, tags = [], onPreview, onSelect, onChange, actions,
}) => {
  const hover = useHoverPreview(card, onPreview);
  const row = (element: Element) => element.closest('li') ?? element;

  return (
    <li
      className={styles.cardRow}
      style={aspectStyle(card.aspect)}
      data-row={rowId('pool', card.id)}
      data-aspect={card.aspect}
      data-selected={selected || undefined}
      {...hover}
    >
      <CardArt image={card.image} type={card.type} />
      <CostBadge cost={card.cost} />
      <button
        type="button"
        className={styles.name}
        onClick={event => onPreview(targetFor(card, row(event.currentTarget)), 'hold')}
        onFocus={event => {
          onSelect?.();
          onPreview(targetFor(card, row(event.currentTarget)), 'focus');
        }}
        onBlur={() => onPreview(null, 'focus')}
      >
        <span className={styles.title}>
          {card.name}{card.subname && <small> {card.subname}</small>}
        </span>
        <small className={styles.typeLine}>
          {aspectClassification(card.aspect)} {card.type}
          {tags.length > 0 && <span className={styles.tags}> · {tags.join(', ')}</span>}
        </small>
      </button>
      <SetMarkBadge card={card} />
      <ResourceIcons resources={card.resources} />
      <span className={styles.controls} data-controls>
        {actions && <ActionsToggle card={card} open={actions.open} onOpen={actions.onOpen} />}
        {onChange && <QuantityControl name={card.name} copies={copies} limit={limit} onChange={onChange} />}
      </span>
      {actions && <RowActions card={card} {...actions} />}
    </li>
  );
};

export default CardRow;
