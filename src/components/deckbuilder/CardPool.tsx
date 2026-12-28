import React, { useContext, useRef, useState } from 'react';
import { RESOURCE_NAMES } from '@/deck/cardCues';
import { Deck, copyLimit } from '@/deck/deck';
import { NO_FILTER, POOL_SORTS, POOL_TYPES, PoolFilter, PoolSort, isFiltered, parseQuery } from '@/deck/poolFilter';
import { FilterPreset, MAX_PRESET_NAME } from '@/deck/presets';
import { SHORTCUT_LEGEND } from '@/deck/shortcuts';
import { ASPECTS, BASIC, CatalogCard } from '@/utils/cardCatalog';
import CardRulesText from '../card-rules-text/CardRulesText';
import { aspectStyle } from './CardBits';
import CardRow, { PreviewSource } from './CardRow';
import CardTile from './CardTile';
import Chips, { Chip } from './Chips';
import { HoverTarget } from './HoverCard';
import { FitContext, LINE, PagedList, PagerHandle, useRoomBelow } from './Paged';
import { RowActionsProps } from './RowActions';
import sharedStyles from '@/styles/Shared.module.css';
import styles from './Deckbuilder.module.css';

/** Rows per page when the screen is not fitted, as before paging by height. */
const PAGE_SIZE = 60;

const ASPECT_CHIPS: Chip[] = [...ASPECTS, BASIC].map(value => ({ value, name: `Show ${value} cards`, style: aspectStyle(value) }));
const TYPE_CHIPS: Chip[] = POOL_TYPES.map(value => ({ value, name: value }));
const COST_CHIPS: Chip[] = ['0', '1', '2', '3', '4', '5', 'X'].map(value =>
  (value === '5' ? { value, name: 'Cost 5 or more', face: '5+' } : { value, name: `Cost ${value}` }));
const RESOURCE_CHIPS: Chip[] = Object.entries(RESOURCE_NAMES).map(([value, name]) =>
  ({ value, name, face: <CardRulesText text={`{${value}}`} /> }));
const MEMBERSHIP_CHIPS: Chip[] = [{ value: 'in', name: 'In deck', face: 'In deck' }, { value: 'out', name: 'Outside deck', face: 'Outside deck' }];

export interface PresetProps {
  presets: FilterPreset[];
  status: string;
  /** False when there is no room for another filter. */
  onSave: (name: string) => boolean;
  onApply: (preset: FilterPreset) => void;
  onDelete: (name: string) => void;
}

const rowHeight = () => LINE.row;
const cardKey = (card: CatalogCard) => card.id;
const presetKey = (preset: FilterPreset) => preset.name;
/** Kept clear between the saved filters and the bottom of the window. */
const POPOVER_GAP = 8;

const Presets: React.FC<PresetProps> = ({ presets, status, onSave, onApply, onDelete }) => {
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  const fit = useContext(FitContext);
  const popover = useRef<HTMLDivElement>(null);
  const room = useRoomBelow(popover, fit && open);
  return (
    <details className={styles.presets} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>Saved filters ({presets.length})</summary>
      <div ref={popover} className={styles.popover} style={room === null ? undefined : { maxHeight: room - POPOVER_GAP }}>
      <form
        className={styles.row}
        onSubmit={event => {
          event.preventDefault();
          if (onSave(name)) setName('');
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
        // As tall as every filter needs; the popover shrinks it to what the window has, and the list pages.
        <div className={styles.presetPages} style={{ height: presets.length * LINE.row }}>
          <PagedList
            items={presets}
            keyOf={presetKey}
            heightOf={rowHeight}
            label="saved filters"
            render={preset => (
              <li className={styles.presetRow}>
                <button type="button" title={preset.name} onClick={() => onApply(preset)}>{preset.name}</button>
                <button type="button" aria-label={`Delete saved filter ${preset.name}`} onClick={() => onDelete(preset.name)}>×</button>
              </li>
            )}
          />
        </div>
      )}
      </div>
    </details>
  );
};

const ShortcutLegend: React.FC<{ images: boolean }> = ({ images }) => (
  <details className={styles.legend}>
    <summary>Shortcuts</summary>
    <dl className={styles.popover} aria-label="Keyboard shortcuts">
      {SHORTCUT_LEGEND.map(([keys, action]) => (
        <div key={keys}><dt><kbd>{keys}</kbd></dt>
          {/* A card image is a button, so Space presses it; its picture already shows. */}
          <dd>{images && keys === 'Space' ? 'Add one' : action}</dd>
        </div>
      ))}
    </dl>
  </details>
);

interface CardPoolProps {
  deck: Deck;
  tags: Record<string, string[]>;
  filter: PoolFilter;
  onFilter: (next: PoolFilter) => void;
  matches: CatalogCard[];
  selectedKey: string | null;
  searchRef: React.Ref<HTMLInputElement>;
  onPreview: (target: HoverTarget | null, source: PreviewSource) => void;
  onSelect: (id: string) => void;
  onChange: (card: CatalogCard, copies: number) => void;
  actionsFor: (card: CatalogCard) => RowActionsProps;
  pager: React.Ref<PagerHandle>;
  onPageChange: () => void;
  presets: PresetProps;
  /** Full card faces instead of rows. */
  images: boolean;
  onImages: (images: boolean) => void;
}

const CardPool: React.FC<CardPoolProps> = ({
  deck, tags, filter, onFilter, matches, selectedKey, searchRef, onPreview, onSelect, onChange, actionsFor, pager, onPageChange, presets, images, onImages,
}) => {
  const fit = useContext(FitContext);
  const hints = parseQuery(filter.search).hints;
  const change = (next: Partial<PoolFilter>) => onFilter({ ...filter, ...next });
  const toggle = (key: 'aspects' | 'types' | 'costs' | 'resources' | 'membership') => (value: string) =>
    change({ [key]: filter[key].includes(value) ? filter[key].filter(chosen => chosen !== value) : [...filter[key], value] });
  const canReset = isFiltered(filter) || filter.sort !== NO_FILTER.sort;

  return (
    <section aria-labelledby="pool-heading" className={styles.pool}>
      <div className={styles.poolHead}>
        <div className={styles.row}>
          <h2 id="pool-heading">Cards</h2>
          <span role="group" aria-label="Show cards as" className={styles.scope}>
            <button type="button" aria-pressed={images} onClick={() => onImages(true)}>Images</button>
            <button type="button" aria-pressed={!images} onClick={() => onImages(false)}>List</button>
          </span>
          <label className={styles.inline}>
            Sort
            <select value={filter.sort} onChange={event => change({ sort: event.target.value as PoolSort })}>
              {POOL_SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="button" disabled={!canReset} onClick={() => onFilter(NO_FILTER)}>Reset filters</button>
          <Presets {...presets} />
          <ShortcutLegend images={images} />
        </div>
        <label className={styles.search}>
          <span className={sharedStyles.visuallyHidden}>Name, trait or card text</span>
          <input
            ref={searchRef}
            type="search"
            aria-label="Name, trait or card text"
            value={filter.search}
            placeholder='Search: Nick Fury, t:ally c<=2, trait:x-men, or "draw 1 card"'
            onChange={event => change({ search: event.target.value })}
          />
        </label>
        {hints.length > 0 && <ul className={styles.queryHints} aria-live="polite">{hints.map(hint => <li key={hint}>{hint}</li>)}</ul>}
        <div className={styles.filters}>
          <Chips label="Aspect" options={ASPECT_CHIPS} chosen={filter.aspects} onToggle={toggle('aspects')} />
          <Chips label="Deck" options={MEMBERSHIP_CHIPS} chosen={filter.membership} onToggle={toggle('membership')} />
          <Chips label="Type" options={TYPE_CHIPS} chosen={filter.types} onToggle={toggle('types')} />
          <Chips label="Cost" options={COST_CHIPS} chosen={filter.costs} onToggle={toggle('costs')} />
          <Chips label="Resource" options={RESOURCE_CHIPS} chosen={filter.resources} onToggle={toggle('resources')} />
        </div>
      </div>
      {matches.length === 0 && <p>No cards match. Change the search or turn a filter off.</p>}

      {/* Card faces are too tall to page by the window's height, so they scroll in pages of a fixed length. */}
      <FitContext.Provider value={fit && !images}>
        <PagedList
          items={matches}
          keyOf={cardKey}
          heightOf={rowHeight}
          label="cards"
          listLabel="Cards to add"
          className={images ? styles.tiles : undefined}
          handle={pager}
          selectedKey={selectedKey}
          resetKey={JSON.stringify(filter)}
          fallback={PAGE_SIZE * LINE.row + LINE.pager}
          onPageChange={onPageChange}
          summary={(
            <>
              <span role="status" className={styles.count}>
                {matches.length} {matches.length === 1 ? 'card' : 'cards'}
              </span>
              {images && <span className={styles.count}> · Click to add, right-click to remove</span>}
            </>
          )}
          render={card => (images ? (
            <CardTile
              card={card}
              copies={deck.cards[card.id] ?? 0}
              limit={copyLimit(deck, card)}
              selected={selectedKey === card.id}
              onSelect={() => onSelect(card.id)}
              onChange={copies => onChange(card, copies)}
            />
          ) : (
            <CardRow
              card={card}
              copies={deck.cards[card.id] ?? 0}
              limit={copyLimit(deck, card)}
              selected={selectedKey === card.id}
              tags={tags[card.id]}
              onPreview={onPreview}
              onSelect={() => onSelect(card.id)}
              onChange={copies => onChange(card, copies)}
              actions={actionsFor(card)}
            />
          ))}
        />
      </FitContext.Provider>
    </section>
  );
};

export default CardPool;
