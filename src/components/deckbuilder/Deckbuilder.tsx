import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { GroupBy } from '@/deck/analysis';
import { identityImage } from '@/deck/cardCues';
import { MAX_DECK_SIZE, MIN_DECK_SIZE, aspectCountFor, chooseHero, copyLimit, deckSize, toggleAspect, validateDeck } from '@/deck/deck';
import {
  Draft, History, addTag, moveToCandidates, moveToDeck, record, redo, removeTag, setDeckCopies, startHistory, toggleCandidate, undo,
} from '@/deck/draft';
import {
  LEGACY_DECK_KEY, LIBRARY_KEY, Library, activeDeck, createDeck, deleteDeck, deleteSnapshot, duplicateDeck, loadLibrary, renameDeck,
  restoreSnapshot, saveLibrary, switchDeck, takeSnapshot, updateActiveDraft,
} from '@/deck/library';
import { NO_FILTER, PoolFilter, filterPool } from '@/deck/poolFilter';
import { FilterPreset, cleanPresetName, deletePreset, loadPresets, savePreset, storePresets } from '@/deck/presets';
import { moveSelection, shortcutFor } from '@/deck/shortcuts';
import { readStored, writeStored } from '@/utils/browserStorage';
import { ASPECTS, CatalogCard, HEROES, NEWEST_PACK, catalogCard, heroById } from '@/utils/cardCatalog';
import { officialImageSource } from '@/utils/cardImage';
import Analysis from './Analysis';
import { CardArt, aspectStyle } from './CardBits';
import CardPool, { PAGE_SIZE } from './CardPool';
import { rowId } from './CardRow';
import DeckList, { deckRowIds } from './DeckList';
import ExportPanel from './ExportPanel';
import HandTester from './HandTester';
import HoverCard, { HoverTarget } from './HoverCard';
import Inspector from './Inspector';
import LibraryPanel from './LibraryPanel';
import styles from './Deckbuilder.module.css';

/* ---------- Layout ---------- */

const LAYOUT_KEY = 'octobot-deckbuilder-layout';
/** Browser, inspector and deck, in percent of the workspace. */
interface Layout { pool: number; inspector: number }
const DEFAULT_LAYOUT: Layout = { pool: 45, inspector: 25 };
const LIMITS = { pool: [30, 60], inspector: [16, 40], deck: [22, 50] } as const;
const STEP = 2;

const within = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;
const isValidLayout = (layout: Layout) =>
  within(layout.pool, LIMITS.pool) && within(layout.inspector, LIMITS.inspector) && within(100 - layout.pool - layout.inspector, LIMITS.deck);

export const parseLayout = (value: unknown): Layout => {
  if (typeof value !== 'object' || value === null) return DEFAULT_LAYOUT;
  const { pool, inspector } = value as Record<string, unknown>;
  const layout = { pool: Number(pool), inspector: Number(inspector) };
  return Number.isFinite(layout.pool) && Number.isFinite(layout.inspector) && isValidLayout(layout) ? layout : DEFAULT_LAYOUT;
};

/** Moves one divider; a move that would squeeze a column past its minimum is refused. */
const resize = (layout: Layout, divider: 'pool' | 'inspector', by: number): Layout => {
  const next = divider === 'pool'
    ? { pool: layout.pool + by, inspector: layout.inspector - by }
    : { pool: layout.pool, inspector: layout.inspector + by };
  return isValidLayout(next) ? next : layout;
};

const WIDE = '(min-width: 1200px)';
const subscribe = (query: string) => (notify: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
const useMedia = (query: string): boolean =>
  useSyncExternalStore(useMemo(() => subscribe(query), [query]), () => window.matchMedia(query).matches, () => false);

const Divider: React.FC<{ label: string; value: number; onMove: (by: number) => void; onReset: () => void; width: () => number }> =
  ({ label, value, onMove, onReset, width }) => {
    const start = useRef<{ x: number; moved: number } | null>(null);
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={100}
        tabIndex={0}
        className={styles.divider}
        title="Drag to resize. Double-click to reset."
        onDoubleClick={onReset}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            event.stopPropagation();
            onMove(event.key === 'ArrowLeft' ? -STEP : STEP);
          } else if (event.key === 'Home') {
            event.preventDefault();
            onReset();
          }
        }}
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { x: event.clientX, moved: 0 };
        }}
        onPointerMove={event => {
          if (!start.current) return;
          const percent = ((event.clientX - start.current.x) / Math.max(1, width())) * 100;
          const step = Math.trunc((percent - start.current.moved) / STEP) * STEP;
          if (step !== 0) {
            start.current.moved += step;
            onMove(step);
          }
        }}
        onPointerUp={() => { start.current = null; }}
        onPointerCancel={() => { start.current = null; }}
      />
    );
  };

/* ---------- Draft state ---------- */

interface State {
  library: Library;
  history: History<Draft>;
  /** Undo history of decks not open now, kept apart per deck. */
  others: Record<string, History<Draft>>;
}

type Action =
  | { type: 'edit'; change: (draft: Draft) => Draft }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'library'; change: (library: Library, now: number) => Library };

const withHistory = (state: State, history: History<Draft>): State =>
  (history === state.history ? state : { ...state, history, library: updateActiveDraft(state.library, history.present, Date.now()) });

const reducer = (state: State, action: Action): State => {
  switch (action.type) {
    case 'edit': return withHistory(state, record(state.history, action.change(state.history.present)));
    case 'undo': return withHistory(state, undo(state.history));
    case 'redo': return withHistory(state, redo(state.history));
    case 'library': {
      const library = action.change(state.library, Date.now());
      if (library === state.library) return state;
      if (library.activeId === state.library.activeId) return { ...state, library };
      const others = Object.fromEntries(Object.entries({ ...state.others, [state.library.activeId]: state.history })
        .filter(([id]) => library.decks.some(deck => deck.id === id)));
      const draft = activeDeck(library).draft;
      const kept = others[library.activeId];
      const { [library.activeId]: _open, ...rest } = others;
      return { library, history: kept?.present === draft ? kept : startHistory(draft), others: rest };
    }
  }
};

type SaveState = 'saved' | 'failed' | 'readonly' | 'stale';

const SAVE_TEXT: Record<SaveState, string> = {
  saved: 'Saved in this browser.',
  failed: 'Not saved: this browser refused. Copy the deck before you leave.',
  readonly: 'Not saving.',
  stale: 'Another tab changed your decks. Reload this page; changes here are not saved.',
};

type View = 'deck' | 'analysis' | 'library' | 'hand';
const VIEWS: Array<[View, string]> = [['deck', 'Deck'], ['analysis', 'Analysis'], ['library', 'Decks'], ['hand', 'Test hand']];

interface Selection { list: string; id: string }

/** Loaded only in the browser, so saved decks can be read before the first render. */
const Deckbuilder: React.FC = () => {
  const [loaded] = useState(() => loadLibrary());
  const [state, dispatch] = useReducer(reducer, null, () => ({
    library: loaded.library, history: startHistory(activeDeck(loaded.library).draft), others: {},
  }));
  const [saveState, setSaveState] = useState<SaveState>(loaded.writable ? 'saved' : 'readonly');
  const stale = useRef(false);
  const draft = state.history.present;
  const { deck } = draft;

  const [filter, setFilter] = useState<PoolFilter>(NO_FILTER);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [pinned, setPinned] = useState<CatalogCard | null>(null);
  const [focused, setFocused] = useState<CatalogCard | null>(null);
  const [hovered, setHovered] = useState<HoverTarget | null>(null);
  const [view, setView] = useState<View>('deck');
  const [tab, setTab] = useState<'pool' | 'deck'>('pool');
  const [groupBy, setGroupBy] = useState<GroupBy>('type');
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [presets, setPresets] = useState<FilterPreset[]>(loadPresets);
  const [presetStatus, setPresetStatus] = useState('');
  const [layout, setLayout] = useState<Layout>(() => parseLayout(readStored(LAYOUT_KEY)));
  const wide = useMedia(WIDE);
  const workspace = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (stale.current || !loaded.writable) return;
    // Storage is outside React; whether it accepted the write is the one thing it reports back.
    const saved = saveLibrary(state.library);
    queueMicrotask(() => setSaveState(saved ? 'saved' : 'failed'));
  }, [state.library, loaded.writable]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LIBRARY_KEY && event.key !== LEGACY_DECK_KEY && event.key !== null) return;
      stale.current = true;
      setSaveState('stale');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (saveState === 'saved') return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState]);

  const changeLayout = (next: Layout) => {
    setLayout(next);
    writeStored(LAYOUT_KEY, next);
  };

  const hero = deck.heroId ? heroById(deck.heroId) : null;
  const identityArt = hero && identityImage(hero);
  const size = deckSize(deck);
  const problems = validateDeck(deck);
  const needed = aspectCountFor(deck.heroId);
  const matches = useMemo(() => filterPool(deck, filter, draft.candidates), [deck, filter, draft.candidates]);
  const poolIds = useMemo(() => matches.slice(0, shown).map(card => card.id), [matches, shown]);
  const deckIds = useMemo(() => deckRowIds(draft, groupBy, collapsed), [draft, groupBy, collapsed]);
  const kitIds = useMemo(() => new Set(hero?.kit.map(card => card.id) ?? []), [hero]);
  /** A selection the list no longer shows is no selection. */
  const current = selected && (selected.list === 'pool' ? poolIds : selected.list === 'deck' ? deckIds : [...kitIds]).includes(selected.id) ? selected : null;
  const inspected = focused ?? (wide ? hovered?.card : null) ?? pinned;

  const edit = useCallback((change: (draft: Draft) => Draft) => dispatch({ type: 'edit', change }), []);
  const changeCopies = (card: CatalogCard, copies: number) => edit(draft => setDeckCopies(draft, card, copies));
  const changeLibrary = (change: (library: Library, now: number) => Library) => {
    dispatch({ type: 'library', change });
    setSelected(null);
    setPinned(null);
  };

  const onFilter = (next: PoolFilter) => {
    setFilter(next);
    setShown(PAGE_SIZE);
    setHovered(null);
    const visible = new Set(filterPool(deck, next, draft.candidates).slice(0, PAGE_SIZE).map(card => card.id));
    if (selected?.list === 'pool' && !visible.has(selected.id)) setSelected(null);
    if (pinned && !visible.has(pinned.id) && !deck.cards[pinned.id] && !kitIds.has(pinned.id)) setPinned(null);
  };

  const pin = (card: CatalogCard) => setPinned(current => (current?.id === card.id ? null : card));
  const focusCard = (list: string) => (card: CatalogCard | null) => {
    setFocused(card);
    if (card) setSelected({ list, id: card.id });
  };

  /** A row the keyboard moved to; focused once it has rendered as selected. */
  const focusRequest = useRef<string | null>(null);
  useEffect(() => {
    if (!current || focusRequest.current !== rowId(current.list, current.id)) return;
    focusRequest.current = null;
    document.querySelector<HTMLElement>(`[data-row="${rowId(current.list, current.id)}"] button`)?.focus({ preventScroll: false });
  }, [current]);

  const latest = useRef({ current, poolIds, deckIds, deck, pinned, edit });
  useEffect(() => {
    latest.current = { current, poolIds, deckIds, deck, pinned, edit };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = shortcutFor(event);
      if (!shortcut) return;
      const { current: chosen, poolIds: pool, deckIds: inDeck, deck: open, pinned: pin, edit: apply } = latest.current;
      const card = chosen ? catalogCard(chosen.id) : null;
      const editable = card && chosen && chosen.list !== 'kit' ? card : null;

      switch (shortcut.kind) {
        case 'focus-search':
          setTab('pool');
          searchRef.current?.focus();
          break;
        case 'move': {
          const list = chosen?.list === 'deck' ? 'deck' : 'pool';
          const id = moveSelection(list === 'deck' ? inDeck : pool, chosen?.id ?? null, shortcut.by);
          if (!id) return;
          focusRequest.current = rowId(list, id);
          setSelected({ list, id });
          break;
        }
        case 'set':
          if (!editable || shortcut.copies > copyLimit(open, editable)) return;
          apply(draft => setDeckCopies(draft, editable, shortcut.copies));
          break;
        case 'adjust':
          if (!editable) return;
          apply(draft => setDeckCopies(draft, editable, (draft.deck.cards[editable.id] ?? 0) + shortcut.by));
          break;
        case 'pin':
          if (!card) return;
          setPinned(previous => (previous?.id === card.id ? null : card));
          break;
        case 'maybe':
          if (!editable) return;
          apply(draft => toggleCandidate(draft, editable));
          break;
        case 'dismiss':
          setHovered(null);
          if (pin) setPinned(null);
          else if (chosen) setSelected(null);
          else return;
          break;
        case 'undo':
          dispatch({ type: 'undo' });
          break;
        case 'redo':
          dispatch({ type: 'redo' });
          break;
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const savePresetNamed = (name: string) => {
    const { presets: next, replaced } = savePreset(presets, name, filter);
    setPresets(next);
    const label = cleanPresetName(name);
    setPresetStatus(!storePresets(next) ? 'This browser refused to save filters.' : replaced ? `Updated "${label}".` : `Saved "${label}".`);
  };
  const applyPreset = (preset: FilterPreset) => {
    onFilter(preset.filter);
    setPresetStatus(`Using "${preset.name}".`);
  };
  const removePreset = (name: string) => {
    const next = deletePreset(presets, name);
    setPresets(next);
    setPresetStatus(storePresets(next) ? `Deleted "${name}".` : 'This browser refused to save filters.');
  };

  const canPlay = saveState === 'saved' && (deck.heroId !== null || size > 0);
  const notice = loaded.notice && saveState === 'readonly' ? loaded.notice : SAVE_TEXT[saveState];
  const openDeck = activeDeck(state.library);

  const inspector = (
    <Inspector
      card={inspected}
      pinned={pinned !== null && inspected?.id === pinned.id}
      draft={draft}
      fixed={inspected !== null && kitIds.has(inspected.id)}
      onChange={changeCopies}
      onToggleMaybe={card => edit(draft => toggleCandidate(draft, card))}
      onMoveToDeck={card => edit(draft => moveToDeck(draft, card))}
      onMoveToMaybe={card => edit(draft => moveToCandidates(draft, card))}
      onAddTag={(card, tag) => edit(draft => addTag(draft, card.id, tag))}
      onRemoveTag={(card, tag) => edit(draft => removeTag(draft, card.id, tag))}
      onUnpin={() => setPinned(null)}
    />
  );
  const previewImage = !wide && pinned ? officialImageSource(pinned.image) : null;

  return (
    <div className={styles.builder} data-wide={wide || undefined}>
      <div className={styles.setup}>
        {identityArt ? <CardArt key={identityArt} image={identityArt} type="Hero" size="identity" /> : <span className={styles.noHero} aria-hidden="true">?</span>}
        <label>
          Hero
          <select value={deck.heroId ?? ''} onChange={event => edit(draft => ({ ...draft, deck: chooseHero(draft.deck, event.target.value || null) }))}>
            <option value="">Choose a hero</option>
            {HEROES.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
        <div role="group" aria-label={`Aspect (choose ${needed})`} className={styles.row}>
          <span aria-hidden="true">{needed === 1 ? 'Aspect' : `${needed} aspects`}</span>
          {ASPECTS.map(aspect => (
            <button
              key={aspect}
              type="button"
              className={styles.toggle}
              style={aspectStyle(aspect)}
              data-accent
              aria-pressed={deck.aspects.includes(aspect)}
              onClick={() => edit(draft => ({ ...draft, deck: toggleAspect(draft.deck, aspect) }))}
            >
              {aspect}
            </button>
          ))}
        </div>
        <div className={styles.summary}>
          <strong>{openDeck.name}</strong>
          <span role="status" aria-label="Deck size">{size} of {MIN_DECK_SIZE}-{MAX_DECK_SIZE} cards</span>
          <span className={problems.length > 0 ? styles.warning : styles.ready}>
            {problems.length > 0 ? `${problems.length} to fix` : 'Legal'}
          </span>
          <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={state.history.past.length === 0} onClick={() => dispatch({ type: 'undo' })}>↶</button>
          <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={state.history.future.length === 0} onClick={() => dispatch({ type: 'redo' })}>↷</button>
          {canPlay
            ? <Link className={styles.playLink} href="/play?add=/deckbuilder">Play this deck</Link>
            : <span className={styles.hint} title="Play reads the saved deck, so it waits until this one is saved.">Play waits for a saved deck</span>}
        </div>
      </div>
      <p className={styles.hint} data-save={saveState}>{notice} Cards through {NEWEST_PACK}.</p>

      <div className={styles.tabs} role="group" aria-label="View">
        <button type="button" aria-pressed={tab === 'pool'} onClick={() => setTab('pool')}>Cards</button>
        <button type="button" aria-pressed={tab === 'deck'} onClick={() => setTab('deck')}>Deck ({size})</button>
      </div>

      <div
        ref={workspace}
        className={styles.columns}
        data-tab={tab}
        style={wide ? { gridTemplateColumns: `minmax(420px, ${layout.pool}fr) 8px minmax(240px, ${layout.inspector}fr) 8px minmax(340px, ${100 - layout.pool - layout.inspector}fr)` } : undefined}
      >
        <CardPool
          deck={deck}
          candidates={draft.candidates}
          tags={draft.tags}
          filter={filter}
          onFilter={onFilter}
          matches={matches}
          shown={shown}
          onShowMore={() => setShown(count => count + PAGE_SIZE)}
          selectedId={current?.list === 'pool' ? current.id : null}
          searchRef={searchRef}
          onPin={pin}
          onFocusCard={focusCard('pool')}
          onHover={setHovered}
          onChange={changeCopies}
          onToggleMaybe={card => edit(draft => toggleCandidate(draft, card))}
          presets={{ presets, status: presetStatus, onSave: savePresetNamed, onApply: applyPreset, onDelete: removePreset }}
        />

        {wide && (
          <>
            <Divider
              label="Resize card list"
              value={layout.pool}
              width={() => workspace.current?.clientWidth ?? 1}
              onMove={by => changeLayout(resize(layout, 'pool', by))}
              onReset={() => changeLayout(DEFAULT_LAYOUT)}
            />
            {inspector}
            <Divider
              label="Resize card details"
              value={layout.inspector}
              width={() => workspace.current?.clientWidth ?? 1}
              onMove={by => changeLayout(resize(layout, 'inspector', by))}
              onReset={() => changeLayout(DEFAULT_LAYOUT)}
            />
          </>
        )}

        <section aria-labelledby="deck-heading" className={styles.deck}>
          <div className={styles.deckHeader}>
            <h2 id="deck-heading" className={styles.visuallyHidden}>Deck</h2>
            <div role="group" aria-label="Deck view" className={styles.viewTabs}>
              {VIEWS.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>
              ))}
            </div>
            <span>{size} of {MIN_DECK_SIZE}-{MAX_DECK_SIZE}</span>
          </div>

          {view === 'deck' && (
            <>
              {problems.length > 0
                ? <ul className={styles.notice} aria-label="Things to fix">{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>
                : <p className={styles.ready}>This deck is legal.</p>}
              <DeckList
                draft={draft}
                hero={hero}
                groupBy={groupBy}
                onGroupBy={setGroupBy}
                collapsed={collapsed}
                onToggleGroup={key => setCollapsed(open => {
                  const next = new Set(open);
                  if (!next.delete(key)) next.add(key);
                  return next;
                })}
                selectedId={current?.list === 'deck' ? current.id : null}
                onPin={pin}
                onFocusCard={card => focusCard(card && kitIds.has(card.id) && !deck.cards[card.id] ? 'kit' : 'deck')(card)}
                onChange={changeCopies}
                onToggleMaybe={card => edit(draft => toggleCandidate(draft, card))}
                onMoveToDeck={card => edit(draft => moveToDeck(draft, card))}
              />
              <ExportPanel deck={deck} heroLabel={hero?.label ?? null} />
            </>
          )}
          {view === 'analysis' && <Analysis deck={deck} />}
          {view === 'library' && (
            <LibraryPanel
              library={state.library}
              onCreate={() => changeLibrary((library, now) => createDeck(library, now))}
              onSwitch={id => changeLibrary(library => switchDeck(library, id))}
              onRename={(id, name) => changeLibrary((library, now) => renameDeck(library, id, name, now))}
              onDuplicate={id => changeLibrary((library, now) => duplicateDeck(library, id, now))}
              onDelete={id => {
                const name = state.library.decks.find(entry => entry.id === id)?.name ?? 'this deck';
                if (window.confirm(`Delete ${name}? Its snapshots go too. This cannot be undone.`)) changeLibrary(library => deleteDeck(library, id));
              }}
              onSnapshot={name => changeLibrary((library, now) => takeSnapshot(library, name, now))}
              onRestore={(deckId, snapshotId) => changeLibrary((library, now) => restoreSnapshot(library, deckId, snapshotId, now))}
              onDeleteSnapshot={(deckId, snapshotId) => changeLibrary(library => deleteSnapshot(library, deckId, snapshotId))}
            />
          )}
          {view === 'hand' && <HandTester key={state.library.activeId} deck={deck} tags={draft.tags} />}
        </section>
      </div>

      {/* Below the wide layout the inspector has no column: the mouse shows a floating image, and a pin a small preview. */}
      {!wide && hovered && poolIds.includes(hovered.card.id) && <HoverCard target={hovered} />}
      {!wide && pinned && (
        <aside className={styles.preview} aria-label={`${pinned.name} preview`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here. */}
          {previewImage ? <img src={previewImage} alt={pinned.name} /> : <p>{pinned.name}</p>}
          <div className={styles.row}>
            <a href={`/card/${pinned.image}`} target="_blank" rel="noopener noreferrer">Details</a>
            <button type="button" onClick={() => setPinned(null)}>Close preview</button>
          </div>
        </aside>
      )}
    </div>
  );
};

export default Deckbuilder;
