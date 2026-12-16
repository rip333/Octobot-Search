import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Deck, copyLimit } from '@/deck/deck';
import { NO_FILTER, POOL_TYPES, PoolFilter, filterPool } from '@/deck/poolFilter';
import { ASPECTS, BASIC, CatalogCard } from '@/utils/cardCatalog';
import CardRulesText from '../card-rules-text/CardRulesText';
import Chips, { Chip } from './Chips';
import HoverCard, { HoverTarget } from './HoverCard';
import styles from './Deckbuilder.module.css';

const PAGE_SIZE = 60;
/** Long enough that crossing the list does not load every card on the way. */
const HOVER_DELAY_MS = 80;

/** Named apart from the buttons above the list, which choose the deck's own aspect. */
const ASPECT_CHIPS: Chip[] = [...ASPECTS, BASIC].map(value => ({ value, name: `Show ${value} cards` }));
const TYPE_CHIPS: Chip[] = POOL_TYPES.map(value => ({ value, name: value }));
const COST_CHIPS: Chip[] = ['0', '1', '2', '3', '4', '5'].map(value =>
  (value === '5' ? { value, name: 'Cost 5 or more', face: '5+' } : { value, name: `Cost ${value}` }));
const RESOURCE_CHIPS: Chip[] = [['p', 'Physical'], ['m', 'Mental'], ['e', 'Energy'], ['w', 'Wild']].map(([value, name]) =>
  ({ value, name, face: <CardRulesText text={`{${value}}`} /> }));

interface CardPoolProps {
  deck: Deck;
  onChange: (card: CatalogCard, copies: number) => void;
  onPreview: (card: CatalogCard) => void;
}

const CardPool: React.FC<CardPoolProps> = ({ deck, onChange, onPreview }) => {
  const [filter, setFilter] = useState<PoolFilter>(NO_FILTER);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [hovered, setHovered] = useState<HoverTarget | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);

  const matches = useMemo(() => filterPool(deck, filter), [deck, filter]);
  const visible = matches.slice(0, shown);

  const endHover = () => {
    window.clearTimeout(hoverTimer.current);
    setHovered(null);
  };

  /** Mouse only: a tap also enters the row, and would leave the image stuck there. */
  const startHover = (card: CatalogCard) => (event: React.PointerEvent<HTMLLIElement>) => {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(hoverTimer.current);
    const row = event.currentTarget;
    hoverTimer.current = window.setTimeout(() => {
      const { top, height } = row.getBoundingClientRect();
      const right = row.lastElementChild?.getBoundingClientRect().left ?? 0;
      setHovered({ card, right, middle: top + height / 2 });
    }, HOVER_DELAY_MS);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') endHover();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(hoverTimer.current);
    };
  }, []);

  /** Any new filter starts again from the first page. */
  const change = (next: Partial<PoolFilter>) => {
    setFilter(current => ({ ...current, ...next }));
    setShown(PAGE_SIZE);
  };
  const toggle = (key: Exclude<keyof PoolFilter, 'search'>) => (value: string) =>
    change({ [key]: filter[key].includes(value) ? filter[key].filter(chosen => chosen !== value) : [...filter[key], value] });

  return (
    <section aria-labelledby="pool-heading" className={styles.pool}>
      <h2 id="pool-heading">Cards</h2>
      <label className={styles.search}>
        Name, trait or card text
        <input type="search" value={filter.search} placeholder='Nick Fury, Avenger, or "draw 1 card"' onChange={event => change({ search: event.target.value })} />
      </label>
      <div className={styles.filters}>
        <Chips label="Aspect" options={ASPECT_CHIPS} chosen={filter.aspects} onToggle={toggle('aspects')} />
        <Chips label="Type" options={TYPE_CHIPS} chosen={filter.types} onToggle={toggle('types')} />
        <Chips label="Cost" options={COST_CHIPS} chosen={filter.costs} onToggle={toggle('costs')} />
        <Chips label="Resource" options={RESOURCE_CHIPS} chosen={filter.resources} onToggle={toggle('resources')} />
      </div>

      <p role="status">
        {matches.length} {matches.length === 1 ? 'card' : 'cards'}{filter.aspects.length === 0 && ' allowed in this deck'}
      </p>
      {matches.length === 0 && <p>No cards match. Change the search or turn a filter off.</p>}

      <ul className={styles.list}>
        {visible.map(card => {
          const copies = deck.cards[card.id] ?? 0;
          return (
            <li key={card.id} data-aspect={card.aspect} onPointerEnter={startHover(card)} onPointerLeave={endHover}>
              <button type="button" className={styles.name} onClick={() => onPreview(card)}>
                <span>{card.name}{card.subname && <small> {card.subname}</small>}</span>
                <small>
                  {card.aspect} {card.type}{card.cost !== null && `, cost ${card.cost}`}{' '}
                  {card.resources && <span aria-hidden="true"><CardRulesText text={card.resources.replace(/./g, '{$&}')} /></span>}
                </small>
              </button>
              <span className={styles.stepper}>
                <button type="button" aria-label={`Remove one ${card.name}`} disabled={copies === 0} onClick={() => onChange(card, copies - 1)}>−</button>
                <span aria-label={`${copies} in deck`}>{copies}</span>
                <button type="button" aria-label={`Add one ${card.name}`} disabled={copies >= copyLimit(deck, card)} onClick={() => onChange(card, copies + 1)}>+</button>
              </span>
            </li>
          );
        })}
      </ul>
      {/* A row that a filter removes never reports the mouse leaving it. */}
      {hovered && visible.includes(hovered.card) && <HoverCard target={hovered} />}
      {matches.length > shown && (
        <button type="button" onClick={() => setShown(count => count + PAGE_SIZE)}>
          Show {Math.min(PAGE_SIZE, matches.length - shown)} more
        </button>
      )}
    </section>
  );
};

export default CardPool;
