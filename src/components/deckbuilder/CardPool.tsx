import React, { useEffect, useRef, useState } from 'react';
import { RESOURCE_NAMES } from '@/deck/cardCues';
import { Deck, copyLimit, isAllowed } from '@/deck/deck';
import { NO_FILTER, POOL_SORTS, POOL_TYPES, PoolFilter, PoolSort, isFiltered, parseQuery } from '@/deck/poolFilter';
import { FilterPreset, MAX_PRESET_NAME } from '@/deck/presets';
import { SHORTCUT_LEGEND } from '@/deck/shortcuts';
import { ASPECTS, BASIC, CatalogCard } from '@/utils/cardCatalog';
import CardRulesText from '../card-rules-text/CardRulesText';
import { aspectStyle } from './CardBits';
import CardRow from './CardRow';
import Chips, { Chip } from './Chips';
import { HoverTarget } from './HoverCard';
import styles from './Deckbuilder.module.css';

export const PAGE_SIZE = 60;
/** Long enough that crossing the list does not load every card on the way. */
const HOVER_DELAY_MS = 80;

/** Named apart from the buttons above the list, which choose the deck's own aspect. */
const ASPECT_CHIPS: Chip[] = [...ASPECTS, BASIC].map(value => ({ value, name: `Show ${value} cards`, style: aspectStyle(value) }));
const TYPE_CHIPS: Chip[] = POOL_TYPES.map(value => ({ value, name: value }));
const COST_CHIPS: Chip[] = ['0', '1', '2', '3', '4', '5', 'X'].map(value =>
  (value === '5' ? { value, name: 'Cost 5 or more', face: '5+' } : { value, name: `Cost ${value}` }));
const RESOURCE_CHIPS: Chip[] = Object.entries(RESOURCE_NAMES).map(([value, name]) =>
  ({ value, name, face: <CardRulesText text={`{${value}}`} /> }));
const MEMBERSHIP_CHIPS: Chip[] = [{ value: 'in', name: 'In deck', face: 'In deck' }, { value: 'out', name: 'Outside deck', face: 'Outside deck' }];

/** Why a card the player can still add breaks this deck's rules. Advice only. */
export const eligibilityWarning = (deck: Deck, card: CatalogCard): string | null =>
  (isAllowed(deck, card) ? null : `Not allowed: ${card.aspect === "'Pool" ? 'Pool' : card.aspect}`);

export interface PresetProps {
  presets: FilterPreset[];
  status: string;
  onSave: (name: string) => void;
  onApply: (preset: FilterPreset) => void;
  onDelete: (name: string) => void;
}

const Presets: React.FC<PresetProps> = ({ presets, status, onSave, onApply, onDelete }) => {
  const [name, setName] = useState('');
  return (
    <details className={styles.presets}>
      <summary>Saved filters ({presets.length})</summary>
      <form
        className={styles.row}
        onSubmit={event => {
          event.preventDefault();
          onSave(name);
          setName('');
        }}
      >
        <label className={styles.inline}>
          Name
          <input value={name} maxLength={MAX_PRESET_NAME} onChange={event => setName(event.target.value)} placeholder="Cheap allies" />
        </label>
        <button type="submit" disabled={!name.trim()}>Save these filters</button>
      </form>
      <p role="status" className={styles.hint}>{status}</p>
      {presets.length > 0 && (
        <ul className={styles.presetList}>
          {presets.map(preset => (
            <li key={preset.name}>
              <button type="button" onClick={() => onApply(preset)}>{preset.name}</button>
              <button type="button" aria-label={`Delete saved filter ${preset.name}`} onClick={() => onDelete(preset.name)}>×</button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
};

export const ShortcutLegend: React.FC = () => (
  <details className={styles.legend}>
    <summary>Keyboard shortcuts</summary>
    <dl>
      {SHORTCUT_LEGEND.map(([keys, action]) => (
        <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{action}</dd></div>
      ))}
    </dl>
  </details>
);

interface CardPoolProps {
  deck: Deck;
  candidates: Record<string, number>;
  tags: Record<string, string[]>;
  filter: PoolFilter;
  onFilter: (next: PoolFilter) => void;
  matches: CatalogCard[];
  shown: number;
  onShowMore: () => void;
  selectedId: string | null;
  searchRef: React.Ref<HTMLInputElement>;
  onPin: (card: CatalogCard) => void;
  onFocusCard: (card: CatalogCard | null) => void;
  onHover: (target: HoverTarget | null) => void;
  onChange: (card: CatalogCard, copies: number) => void;
  onToggleMaybe: (card: CatalogCard) => void;
  presets: PresetProps;
}

const CardPool: React.FC<CardPoolProps> = ({
  deck, candidates, tags, filter, onFilter, matches, shown, onShowMore, selectedId, searchRef, onPin, onFocusCard, onHover, onChange, onToggleMaybe, presets,
}) => {
  const hoverTimer = useRef<number | undefined>(undefined);
  const visible = matches.slice(0, shown);
  const hints = parseQuery(filter.search).hints;

  const endHover = () => {
    window.clearTimeout(hoverTimer.current);
    onHover(null);
  };

  /** Mouse only: a tap also enters the row, and would leave the image stuck there. */
  const startHover = (card: CatalogCard) => (event: React.PointerEvent<HTMLLIElement>) => {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(hoverTimer.current);
    const row = event.currentTarget;
    hoverTimer.current = window.setTimeout(() => {
      const { top, height } = row.getBoundingClientRect();
      const right = row.lastElementChild?.getBoundingClientRect().left ?? 0;
      onHover({ card, right, middle: top + height / 2 });
    }, HOVER_DELAY_MS);
  };

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const change = (next: Partial<PoolFilter>) => onFilter({ ...filter, ...next });
  const toggle = (key: 'aspects' | 'types' | 'costs' | 'resources' | 'membership') => (value: string) =>
    change({ [key]: filter[key].includes(value) ? filter[key].filter(chosen => chosen !== value) : [...filter[key], value] });
  const canReset = isFiltered(filter) || filter.scope !== NO_FILTER.scope || filter.sort !== NO_FILTER.sort;

  return (
    <section aria-labelledby="pool-heading" className={styles.pool}>
      <div className={styles.poolHead}>
        <div className={styles.row}>
          <h2 id="pool-heading">Cards</h2>
          <div role="group" aria-label="Which cards" className={styles.scope}>
            <button type="button" aria-pressed={filter.scope === 'eligible'} onClick={() => change({ scope: 'eligible' })}>Eligible</button>
            <button type="button" aria-pressed={filter.scope === 'all'} onClick={() => change({ scope: 'all' })}>All cards</button>
          </div>
          <label className={styles.inline}>
            Sort
            <select value={filter.sort} onChange={event => change({ sort: event.target.value as PoolSort })}>
              {POOL_SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="button" disabled={!canReset} onClick={() => onFilter(NO_FILTER)}>Reset filters</button>
        </div>
        <label className={styles.search}>
          Name, trait or card text
          <input
            ref={searchRef}
            type="search"
            value={filter.search}
            placeholder='Nick Fury, t:ally c<=2, trait:x-men, or "draw 1 card"'
            onChange={event => change({ search: event.target.value })}
          />
        </label>
        {hints.length > 0 && <ul className={styles.queryHints} aria-live="polite">{hints.map(hint => <li key={hint}>{hint}</li>)}</ul>}
        <div className={styles.filters}>
          <Chips label="Aspect" options={ASPECT_CHIPS} chosen={filter.aspects} onToggle={toggle('aspects')} />
          <Chips label="Type" options={TYPE_CHIPS} chosen={filter.types} onToggle={toggle('types')} />
          <Chips label="Cost" options={COST_CHIPS} chosen={filter.costs} onToggle={toggle('costs')} />
          <Chips label="Resource" options={RESOURCE_CHIPS} chosen={filter.resources} onToggle={toggle('resources')} />
          <Chips label="Deck" options={MEMBERSHIP_CHIPS} chosen={filter.membership} onToggle={toggle('membership')} />
        </div>
        <div className={styles.row}>
          <Presets {...presets} />
          <ShortcutLegend />
        </div>
        <p role="status" className={styles.count}>
          {matches.length} {matches.length === 1 ? 'card' : 'cards'}{filter.scope === 'eligible' && ' allowed in this deck'}
        </p>
      </div>
      {matches.length === 0 && <p>No cards match. Change the search, turn a filter off, or show All cards.</p>}

      <ul className={styles.list} aria-label="Cards to add">
        {visible.map(card => (
          <CardRow
            key={card.id}
            card={card}
            list="pool"
            copies={deck.cards[card.id] ?? 0}
            limit={copyLimit(deck, card)}
            candidates={candidates[card.id] ?? 0}
            warning={eligibilityWarning(deck, card)}
            selected={selectedId === card.id}
            tags={tags[card.id]}
            onPin={onPin}
            onFocusCard={onFocusCard}
            onPointerEnter={startHover(card)}
            onPointerLeave={endHover}
            onChange={copies => onChange(card, copies)}
            onToggleMaybe={() => onToggleMaybe(card)}
          />
        ))}
      </ul>
      {matches.length > shown && (
        <button type="button" onClick={onShowMore}>
          Show {Math.min(PAGE_SIZE, matches.length - shown)} more
        </button>
      )}
    </section>
  );
};

export default CardPool;
