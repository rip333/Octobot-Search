import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { GroupBy } from '@/deck/analysis';
import { identityImage } from '@/deck/cardCues';
import { EMPTY_DECK, MAX_DECK_SIZE, MIN_DECK_SIZE, chooseHero, copyLimit, deckSize, validateDeck } from '@/deck/deck';
import {
  Draft, EMPTY_DRAFT, History, addTag, record, redo, removeTag, setDeckCopies, startHistory, undo,
} from '@/deck/draft';
import { LEGACY_DECK_KEY, LIBRARY_KEY, Library, activeDeck, libraryWith, loadLibrary, saveLibrary, updateActiveDraft } from '@/deck/library';
import { NO_FILTER, PoolFilter, filterPool } from '@/deck/poolFilter';
import { FilterPreset, MAX_PRESETS, cleanPresetName, deletePreset, loadPresets, savePreset, storePresets } from '@/deck/presets';
import { moveSelection, shortcutFor } from '@/deck/shortcuts';
import { readStored, writeStored } from '@/utils/browserStorage';
import { CatalogCard, catalogCard, heroById } from '@/utils/cardCatalog';
import Analysis from './Analysis';
import { CardArt } from './CardBits';
import CardPool from './CardPool';
import { PreviewSource, rowId } from './CardRow';
import DeckList, { KitList, deckRowKeys } from './DeckList';
import ExportPanel from './ExportPanel';
import HandTester from './HandTester';
import HeroChooser from './HeroChooser';
import HoverCard, { HoverTarget, targetFor } from './HoverCard';
import { FitContext, PagerHandle, useRoomBelow } from './Paged';
import styles from './Deckbuilder.module.css';

/** At this size and above the page fits the screen: two columns, paged lists, no scrolling. */
const WIDE = '(min-width: 1200px) and (min-height: 640px)';
const subscribe = (query: string) => (notify: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
/** False once this browser chose the list; the pool shows card images otherwise. */
const IMAGES_KEY = 'octobot-deck-images';

const useMedia = (query: string): boolean =>
  useSyncExternalStore(useMemo(() => subscribe(query), [query]), () => window.matchMedia(query).matches, () => false);

/* ---------- Draft state ---------- */

interface State {
  library: Library;
  history: History<Draft>;
}

type Action =
  | { type: 'edit'; change: (draft: Draft) => Draft }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset' };

const withHistory = (state: State, history: History<Draft>): State =>
  (history === state.history ? state : { ...state, history, library: updateActiveDraft(state.library, history.present, Date.now()) });

const reducer = (state: State, action: Action): State => {
  switch (action.type) {
    case 'edit': return withHistory(state, record(state.history, action.change(state.history.present)));
    case 'undo': return withHistory(state, undo(state.history));
    case 'redo': return withHistory(state, redo(state.history));
    case 'reset': return { library: libraryWith(EMPTY_DRAFT, Date.now()), history: startHistory(EMPTY_DRAFT) };
  }
};

type SaveState = 'saved' | 'failed' | 'readonly' | 'stale';

/** Shown only when this deck is not being saved. */
const SAVE_TEXT: Record<SaveState, string | null> = {
  saved: null,
  failed: 'Not saved: this browser refused. Copy the deck before you leave.',
  readonly: 'Not saving.',
  stale: 'Another tab changed your deck. Reload this page; changes here are not saved.',
};

type View = 'deck' | 'kit' | 'analysis' | 'hand' | 'export';

/** One line of a list. A card in several deck groups has several lines, and only one is selected. */
interface Selection { list: string; key: string }
interface Preview { target: HoverTarget; list: string }
type Previews = Record<PreviewSource, Preview | null>;
const NO_PREVIEW: Previews = { hover: null, focus: null, hold: null };

/** The selected row, or `null` when it is on another page or in a hidden panel. */
const shownRow = ({ list, key }: Selection): HTMLElement | null => {
  const row = document.querySelector<HTMLElement>(`[data-row="${rowId(list, idOfKey(key))}"][data-selected]`);
  return row && (row.checkVisibility?.() ?? true) ? row : null;
};

/** A card id from a list line's key: `group:id` for deck lines, the id itself elsewhere. */
const idOfKey = (key: string): string => key.slice(key.lastIndexOf(':') + 1);

/** Loaded only in the browser, so saved decks can be read before the first render. */
const Deckbuilder: React.FC = () => {
  const [loaded] = useState(() => loadLibrary());
  const [state, dispatch] = useReducer(reducer, null, () => ({
    library: loaded.library, history: startHistory(activeDeck(loaded.library).draft),
  }));
  const [saveState, setSaveState] = useState<SaveState>(loaded.writable ? 'saved' : 'readonly');
  const [writable, setWritable] = useState(loaded.writable);
  const stale = useRef(false);
  const draft = state.history.present;
  const { deck } = draft;

  const [filter, setFilter] = useState<PoolFilter>(NO_FILTER);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [previews, setPreviews] = useState<Previews>(NO_PREVIEW);
  const [openActions, setOpenActions] = useState<string | null>(null);
  const [view, setView] = useState<View>('deck');
  const [tab, setTab] = useState<'pool' | 'deck'>('pool');
  const [groupBy, setGroupBy] = useState<GroupBy>('type');
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [presets, setPresets] = useState<FilterPreset[]>(loadPresets);
  const [images, setImages] = useState(() => readStored(IMAGES_KEY) !== false);
  const [presetStatus, setPresetStatus] = useState('');
  const [showProblems, setShowProblems] = useState(false);
  /** Open for a change of hero; a deck with nothing in it asks for one on its own. */
  const [changingHero, setChangingHero] = useState(false);
  const [heroless, setHeroless] = useState(false);
  const wide = useMedia(WIDE);
  const builder = useRef<HTMLDivElement>(null);
  const room = useRoomBelow(builder, wide);
  const searchRef = useRef<HTMLInputElement>(null);
  const poolPager = useRef<PagerHandle>(null);
  const deckPager = useRef<PagerHandle>(null);
  const kitPager = useRef<PagerHandle>(null);

  useEffect(() => {
    if (stale.current || !writable) return;
    // Storage is outside React; whether it accepted the write is the one thing it reports back.
    const saved = saveLibrary(state.library);
    queueMicrotask(() => setSaveState(saved ? 'saved' : 'failed'));
  }, [state.library, writable]);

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

  const clearTransient = () => {
    setPreviews(NO_PREVIEW);
    setSelected(null);
    setOpenActions(null);
  };

  // A new hero, by choice or undo, ends every preview and selection of the old one.
  const [heroShown, setHeroShown] = useState(deck.heroId);
  if (heroShown !== deck.heroId) {
    setHeroShown(deck.heroId);
    clearTransient();
  }

  const hero = deck.heroId ? heroById(deck.heroId) : null;
  const identityArt = hero && identityImage(hero);
  const size = deckSize(deck);
  const problems = validateDeck(deck);
  const choosing = changingHero || (deck.heroId === null && size === 0 && !heroless);

  const matches = useMemo(() => filterPool(deck, filter), [deck, filter]);
  const poolIds = useMemo(() => matches.map(card => card.id), [matches]);
  const deckKeys = useMemo(() => deckRowKeys(draft, groupBy, collapsed), [draft, groupBy, collapsed]);
  const kitIds = useMemo(() => hero?.kit.map(card => card.id) ?? [], [hero]);
  const keysOf = useCallback((list: string): string[] =>
    ({ pool: poolIds, deck: deckKeys, kit: kitIds }[list] ?? []), [poolIds, deckKeys, kitIds]);
  /** A selection the list no longer shows is no selection. */
  const current = selected && keysOf(selected.list).includes(selected.key) ? selected : null;

  const shownPreview = previews.hover ?? previews.hold ?? previews.focus;
  const preview = shownPreview && keysOf(shownPreview.list).some(key => idOfKey(key) === shownPreview.target.card.id) ? shownPreview.target : null;

  const edit = useCallback((change: (draft: Draft) => Draft) => dispatch({ type: 'edit', change }), []);
  const changeCopies = (card: CatalogCard, copies: number) => edit(draft => setDeckCopies(draft, card, copies));
  /** Saving is off because the stored data is damaged; only deleting that data turns it on again. */
  const damaged = saveState === 'readonly' && loaded.resettable === true;

  /** Starts over at the hero chooser. One undo step brings the hero and cards back; tags stay. */
  const clearDeck = () => {
    if (damaged) {
      if (!window.confirm('Delete all saved deck data in this browser and start with an empty deck? This cannot be undone.')) return;
      dispatch({ type: 'reset' });
      setWritable(true);
    } else {
      edit(draft => ({ ...draft, deck: EMPTY_DECK }));
    }
    setHeroless(false);
    setChangingHero(false);
    clearTransient();
  };

  const onFilter = (next: PoolFilter) => {
    setFilter(next);
    clearTransient();
  };
  /** Turning a page leaves its selected row behind; a selection in the other list stays. */
  const onPageChange = (list: string) => {
    setPreviews(NO_PREVIEW);
    setOpenActions(null);
    setSelected(chosen => (chosen?.list === list ? null : chosen));
  };

  /** A click on the name that is already held hides the picture; anything else shows it. */
  const previewFor = (list: string) => (target: HoverTarget | null, source: PreviewSource) => setPreviews(shown => {
    if (!target) return shown[source] === null ? shown : { ...shown, [source]: null };
    if (source === 'hold' && shown.hold?.target.card.id === target.card.id) return { ...shown, hold: null, focus: null };
    return { ...shown, [source]: { target, list } };
  });
  const selectIn = (list: string) => (key: string) => setSelected({ list, key });

  const actionsFor = (card: CatalogCard, key: string) => ({
    open: openActions === key,
    onOpen: (open: boolean) => setOpenActions(open ? key : null),
    tags: draft.tags[card.id] ?? [],
    onAddTag: (tag: string) => edit(draft => addTag(draft, card.id, tag)),
    onRemoveTag: (tag: string) => edit(draft => removeTag(draft, card.id, tag)),
  });

  /** A row the keyboard moved to; focused once it has rendered as selected. */
  const focusRequest = useRef<string | null>(null);
  useEffect(() => {
    if (!current || focusRequest.current !== rowId(current.list, current.key)) return;
    focusRequest.current = null;
    // Only the card images scroll, so only they may need to come into view.
    shownRow(current)?.querySelector('button')?.focus({ preventScroll: !(images && current.list === 'pool') });
  }, [current, images]);

  const latest = useRef({ current, keysOf, deck, preview, previews, openActions, choosing, changingHero, edit });
  useEffect(() => {
    latest.current = { current, keysOf, deck, preview, previews, openActions, choosing, changingHero, edit };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { current: held, keysOf: keys, deck: open, preview: shown, previews: all, openActions: actions, choosing: busy, changingHero: changing, edit: apply } = latest.current;
      // An empty deck opens on the chooser with its search focused; undo and redo still work there.
      const empty = busy && !changing;
      const shortcut = shortcutFor(event, empty);
      if (!shortcut || (busy && !(empty && (shortcut.kind === 'undo' || shortcut.kind === 'redo')))) return;
      // Keys act on the row the player can see. A resize or an edit can move the selected one to another page.
      const chosenRow = held && shownRow(held);
      const chosen = chosenRow ? held : null;
      const card = chosen ? catalogCard(idOfKey(chosen.key)) : null;
      const editable = card && chosen && (chosen.list === 'pool' || chosen.list === 'deck') ? card : null;
      const list = chosen?.list ?? 'pool';

      switch (shortcut.kind) {
        case 'focus-search':
          setTab('pool');
          searchRef.current?.focus();
          break;
        case 'move': {
          // With nothing selected the list is the pool, whose keys are card IDs.
          const key = chosen
            ? moveSelection(keys(list), chosen.key, shortcut.by)
            : idOfKey(document.querySelector<HTMLElement>(`[data-row^="${list}:"]`)?.dataset.row ?? '');
          if (!key) return;
          // A resting mouse must not keep its own picture over the one the keys now show.
          setPreviews(NO_PREVIEW);
          setOpenActions(null);
          focusRequest.current = rowId(list, key);
          setSelected({ list, key });
          break;
        }
        case 'page': {
          const lines = { pool: poolPager, deck: deckPager, kit: kitPager }[list]?.current?.turn(shortcut.by);
          const first = lines?.find(key => keys(list).includes(key));
          if (!first) return;
          focusRequest.current = rowId(list, first);
          setSelected({ list, key: first });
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
        case 'preview': {
          if (!card || !chosen || !chosenRow) return;
          const target = all.hold?.target.card.id === card.id ? null : targetFor(card, chosenRow);
          setPreviews(previous => ({ ...previous, focus: null, hold: target && { target, list: chosen.list } }));
          break;
        }
        case 'dismiss':
          if (actions) setOpenActions(null);
          else if (shown) setPreviews(NO_PREVIEW);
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

  const savePresetNamed = (name: string): boolean => {
    const { presets: next, replaced, full } = savePreset(presets, name, filter);
    if (full) {
      setPresetStatus(`Not saved: ${MAX_PRESETS} saved filters is the most. Delete one first.`);
      return false;
    }
    setPresets(next);
    const label = cleanPresetName(name);
    setPresetStatus(!storePresets(next) ? 'This browser refused to save filters.' : replaced ? `Updated "${label}".` : `Saved "${label}".`);
    return true;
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
  const kitCount = hero ? hero.kit.reduce((sum, card) => sum + card.copies, 0) : 0;
  const views: Array<[View, string]> = [
    ['deck', `Deck ${size}`], ['kit', `Hero kit ${kitCount}`],
    ['analysis', 'Analysis'], ['hand', 'Hand'], ['export', 'Export'],
  ];
  const changeView = (next: View) => {
    setView(next);
    clearTransient();
  };
  const listProps = (list: string) => ({
    selectedKey: current?.list === list ? current.key : null,
    onPreview: previewFor(list),
    onSelect: selectIn(list),
    onPageChange: () => onPageChange(list),
  });

  const chooser = choosing && (
    <HeroChooser
      current={deck.heroId}
      onCancel={changingHero ? () => setChangingHero(false) : undefined}
      onSkip={deck.heroId === null ? () => {
        setHeroless(true);
        setChangingHero(false);
      } : undefined}
      onChoose={heroId => {
        if (heroId !== deck.heroId) edit(draft => ({ ...draft, deck: chooseHero(draft.deck, heroId) }));
        setChangingHero(false);
      }}
    />
  );

  return (
    <FitContext.Provider value={wide}>
      <div
        ref={builder}
        className={styles.builder}
        data-wide={wide || undefined}
        data-fit={room !== null || undefined}
        style={room !== null ? { height: room } : undefined}
        onKeyDown={event => {
          if (choosing && changingHero && event.key === 'Escape') setChangingHero(false);
        }}
      >
        <div className={styles.setup}>
          {identityArt ? <CardArt key={identityArt} image={identityArt} type="Hero" size="identity" /> : <span className={styles.noHero} aria-hidden="true">?</span>}
          <div className={styles.heroName}>
            <strong>{hero ? hero.label : 'No hero'}</strong>
            {!choosing && <button type="button" onClick={() => setChangingHero(true)}>{hero ? 'Change hero' : 'Choose a hero'}</button>}
          </div>
          <div className={styles.summary}>
            <span role="status" aria-label="Deck size">{size} of {MIN_DECK_SIZE}-{MAX_DECK_SIZE} cards</span>
            {problems.length > 0 ? (
              <span className={styles.problemsBox}>
                <button type="button" className={styles.warning} aria-expanded={showProblems} onClick={() => setShowProblems(open => !open)} onBlur={() => setShowProblems(false)}>
                  {problems.length} to fix
                </button>
                {showProblems && (
                  <ul className={`${styles.notice} ${styles.problems}`} aria-label="Things to fix">
                    {problems.map(problem => <li key={problem}>{problem}</li>)}
                  </ul>
                )}
              </span>
            ) : <span className={styles.ready}>Ready</span>}
            <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={state.history.past.length === 0} onClick={() => dispatch({ type: 'undo' })}>↶</button>
            <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={state.history.future.length === 0} onClick={() => dispatch({ type: 'redo' })}>↷</button>
            <button type="button" className={styles.clear} title={damaged ? 'Delete the saved data and start over.' : 'Remove the hero and every card. Undo brings them back.'} disabled={!damaged && deck.heroId === null && size === 0} onClick={clearDeck}>Clear deck</button>
            {canPlay
              ? <Link className={styles.playLink} href="/play?add=/deckbuilder">Play this deck</Link>
              : <span className={styles.hint} title="Play reads the saved deck, so it waits until this one is saved.">Play waits for a saved deck</span>}
          </div>
          {notice && <p className={styles.saveNote} role="alert">{notice}</p>}
        </div>

        {chooser || (
          <>
            <div className={styles.tabs} role="group" aria-label="View">
              <button type="button" aria-pressed={tab === 'pool'} onClick={() => setTab('pool')}>Cards</button>
              <button type="button" aria-pressed={tab === 'deck'} onClick={() => setTab('deck')}>Deck ({size})</button>
            </div>

            <div className={styles.columns} data-tab={tab}>
              <CardPool
                deck={deck}
                tags={draft.tags}
                filter={filter}
                onFilter={onFilter}
                matches={matches}
                searchRef={searchRef}
                onChange={changeCopies}
                actionsFor={card => actionsFor(card, `pool:${card.id}`)}
                presets={{ presets, status: presetStatus, onSave: savePresetNamed, onApply: applyPreset, onDelete: removePreset }}
                pager={poolPager}
                images={images}
                onImages={next => {
                  setImages(next);
                  writeStored(IMAGES_KEY, next);
                  clearTransient();
                }}
                {...listProps('pool')}
              />

              <section aria-labelledby="deck-heading" className={styles.deck}>
                <h2 id="deck-heading" className={styles.visuallyHidden}>Deck</h2>
                <div role="group" aria-label="Deck view" className={styles.viewTabs}>
                  {views.map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={view === value} onClick={() => changeView(value)}>{label}</button>
                  ))}
                </div>

                {view === 'deck' && (
                  <DeckList
                    draft={draft}
                    groupBy={groupBy}
                    onGroupBy={next => {
                      setGroupBy(next);
                      clearTransient();
                    }}
                    collapsed={collapsed}
                    onToggleGroup={key => setCollapsed(open => {
                      const next = new Set(open);
                      if (!next.delete(key)) next.add(key);
                      return next;
                    })}
                    onChange={changeCopies}
                    actionsFor={(card, key) => actionsFor(card, key)}
                    pager={deckPager}
                    {...listProps('deck')}
                  />
                )}
                {view === 'kit' && <KitList hero={hero} actionsFor={(card, key) => actionsFor(card, `${key}:${card.id}`)} pager={kitPager} {...listProps('kit')} />}
                {view === 'analysis' && <Analysis deck={deck} />}
                {view === 'hand' && <HandTester deck={deck} tags={draft.tags} />}
                {view === 'export' && <ExportPanel deck={deck} heroLabel={hero?.label ?? null} />}
              </section>
            </div>
          </>
        )}

        {!choosing && preview && <HoverCard target={preview} />}
      </div>
    </FitContext.Provider>
  );
};

export default Deckbuilder;
