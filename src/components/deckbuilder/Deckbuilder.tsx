import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { GroupBy } from '@/deck/analysis';
import { Deck, EMPTY_DECK, chooseHero, deckSize } from '@/deck/deck';
import { deckLink, readDeckLink } from '@/deck/deckLink';
import {
  Draft, EMPTY_DRAFT, History, addTag, record, redo, removeTag, setDeckCopies, startHistory, undo,
} from '@/deck/draft';
import { LEGACY_DECK_KEY, LIBRARY_KEY, Library, activeDeck, libraryWith, loadLibrary, saveLibrary, updateActiveDraft } from '@/deck/library';
import { NO_FILTER, PoolFilter, filterPool } from '@/deck/poolFilter';
import { readStored, writeStored } from '@/utils/browserStorage';
import { CatalogCard, heroById } from '@/utils/cardCatalog';
import type { RouteQuery } from '@/utils/filterQuery';
import Analysis from './Analysis';
import CardPool from './CardPool';
import DeckHeader from './DeckHeader';
import DeckList, { deckRowKeys, heroRowKeys } from './DeckList';
import ExportPanel from './ExportPanel';
import HandTester from './HandTester';
import HeroChooser from './HeroChooser';
import HoverCard from './HoverCard';
import { FitContext, PagerHandle, useRoomBelow } from './Paged';
import { useDeckKeys } from './useDeckKeys';
import { usePresets } from './usePresets';
import { useSelection } from './useSelection';
import sharedStyles from '@/styles/Shared.module.css';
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

type View = 'deck' | 'analysis' | 'hand' | 'export';

const isEmpty = (deck: Deck): boolean => deck.heroId === null && deckSize(deck) === 0;
const withDeck = (deck: Deck) => (draft: Draft): Draft => ({ ...draft, deck });

interface DeckbuilderProps {
  /** The page address, which may hold a shared deck. */
  link?: RouteQuery;
  /** Called once the address is no longer needed. */
  onLinkSettled?: () => void;
}

/** Loaded only in the browser, so saved decks can be read before the first render. */
const Deckbuilder: React.FC<DeckbuilderProps> = ({ link, onLinkSettled }) => {
  const [loaded] = useState(() => loadLibrary());
  const [linked] = useState(() => (link ? readDeckLink(link) : null));
  /** A shared deck opens at once over an empty one. Over any other, it waits for the player. */
  const [offered, setOffered] = useState(() => {
    const saved = activeDeck(loaded.library).draft.deck;
    return linked !== null && !isEmpty(saved) && deckLink(saved) !== deckLink(linked.deck);
  });
  const [state, dispatch] = useReducer(reducer, null, () => {
    const saved: State = { library: loaded.library, history: startHistory(activeDeck(loaded.library).draft) };
    return linked && isEmpty(saved.history.present.deck) ? reducer(saved, { type: 'edit', change: withDeck(linked.deck) }) : saved;
  });
  const [saveState, setSaveState] = useState<SaveState>(loaded.writable ? 'saved' : 'readonly');
  const [writable, setWritable] = useState(loaded.writable);
  const stale = useRef(false);
  const draft = state.history.present;
  const { deck } = draft;

  const [filter, setFilter] = useState<PoolFilter>(NO_FILTER);
  const [view, setView] = useState<View>('deck');
  const [tab, setTab] = useState<'pool' | 'deck'>('pool');
  const [groupBy, setGroupBy] = useState<GroupBy>('type');
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [images, setImages] = useState(() => readStored(IMAGES_KEY) !== false);
  /** Open for a change of hero; a deck with nothing in it asks for one on its own. */
  const [changingHero, setChangingHero] = useState(false);
  const [heroless, setHeroless] = useState(false);
  const wide = useMedia(WIDE);
  const builder = useRef<HTMLDivElement>(null);
  const room = useRoomBelow(builder, wide);
  const searchRef = useRef<HTMLInputElement>(null);
  const poolPager = useRef<PagerHandle>(null);

  useEffect(() => {
    if (stale.current || !writable) return;
    // Storage is outside React; whether it accepted the write is the one thing it reports back.
    const saved = saveLibrary(state.library);
    queueMicrotask(() => setSaveState(saved ? 'saved' : 'failed'));
  }, [state.library, writable]);

  const linkUsed = linked !== null && !offered;
  useEffect(() => {
    if (linkUsed) onLinkSettled?.();
  }, [linkUsed, onLinkSettled]);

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

  const hero = deck.heroId ? heroById(deck.heroId) : null;
  const size = deckSize(deck);
  const choosing = changingHero || (deck.heroId === null && size === 0 && !heroless);

  const matches = useMemo(() => filterPool(deck, filter), [deck, filter]);
  const poolIds = useMemo(() => matches.map(card => card.id), [matches]);
  const deckKeys = useMemo(() => deckRowKeys(draft, groupBy, collapsed), [draft, groupBy, collapsed]);
  const kitIds = useMemo(() => heroRowKeys(hero, collapsed), [hero, collapsed]);
  const selection = useSelection({ pool: poolIds, deck: deckKeys, kit: kitIds }, images);
  const clearTransient = selection.clear;

  // A new hero, by choice or undo, ends every preview and selection of the old one.
  const [heroShown, setHeroShown] = useState(deck.heroId);
  if (heroShown !== deck.heroId) {
    setHeroShown(deck.heroId);
    clearTransient();
  }

  const edit = (change: (draft: Draft) => Draft) => dispatch({ type: 'edit', change });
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

  /** Opening the shared deck is one undo step, and tags stay. */
  const settleLink = (open: boolean) => {
    if (open && linked) {
      edit(withDeck(linked.deck));
      setChangingHero(false);
      clearTransient();
    }
    setOffered(false);
  };

  const onFilter = (next: PoolFilter) => {
    setFilter(next);
    clearTransient();
  };
  /** Turning a page of the pool leaves its selected row behind; a selection in the deck stays. */
  const onPageChange = () => {
    selection.closeExtras();
    selection.deselect('pool');
  };

  const actionsFor = (card: CatalogCard, key: string) => ({
    open: selection.openActions === key,
    onOpen: (open: boolean) => selection.setOpenActions(open ? key : null),
    tags: draft.tags[card.id] ?? [],
    onAddTag: (tag: string) => edit(draft => addTag(draft, card.id, tag)),
    onRemoveTag: (tag: string) => edit(draft => removeTag(draft, card.id, tag)),
  });

  const undoEdit = () => dispatch({ type: 'undo' });
  const redoEdit = () => dispatch({ type: 'redo' });
  useDeckKeys({
    selection,
    deck,
    chooser: changingHero ? 'change' : choosing ? 'first' : null,
    edit,
    onUndo: undoEdit,
    onRedo: redoEdit,
    onSearch: () => {
      setTab('pool');
      searchRef.current?.focus();
    },
    turnPool: by => poolPager.current?.turn(by),
  });

  const presets = usePresets(filter, onFilter);

  const notice = loaded.notice && saveState === 'readonly' ? loaded.notice : SAVE_TEXT[saveState];
  const views: Array<[View, string]> = [
    ['deck', `Deck ${size}`], ['analysis', 'Analysis'], ['hand', 'Hand'], ['export', 'Export'],
  ];
  const changeView = (next: View) => {
    setView(next);
    clearTransient();
  };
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
        <DeckHeader
          deck={deck}
          onChangeHero={choosing ? undefined : () => setChangingHero(true)}
          onUndo={state.history.past.length > 0 ? undoEdit : undefined}
          onRedo={state.history.future.length > 0 ? redoEdit : undefined}
          onClear={clearDeck}
          damaged={damaged}
          saved={saveState === 'saved'}
        >
          {notice && <p className={styles.saveNote} role="alert">{notice}</p>}
          {offered && linked && (
            <div className={styles.linkOffer} role="group" aria-label="Shared deck">
              <span>
                This link holds {(linked.deck.heroId && heroById(linked.deck.heroId)?.label) || 'a deck without a hero'}, {deckSize(linked.deck)} cards.
                Opening it replaces your deck.
              </span>
              <button type="button" onClick={() => settleLink(true)}>Open shared deck</button>
              <button type="button" onClick={() => settleLink(false)}>Keep my deck</button>
            </div>
          )}
          {linked && linked.unknown > 0 && (
            <p className={styles.saveNote} role="status">Left out of the shared deck: {linked.unknown} {linked.unknown === 1 ? 'entry' : 'entries'} this site does not know.</p>
          )}
        </DeckHeader>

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
                presets={presets}
                pager={poolPager}
                images={images}
                onImages={next => {
                  setImages(next);
                  writeStored(IMAGES_KEY, next);
                  clearTransient();
                }}
                onPageChange={onPageChange}
                {...selection.listProps('pool')}
              />

              <section aria-labelledby="deck-heading" className={styles.deck}>
                <h2 id="deck-heading" className={sharedStyles.visuallyHidden}>Deck</h2>
                <div role="group" aria-label="Deck view" className={styles.viewTabs}>
                  {views.map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={view === value} onClick={() => changeView(value)}>{label}</button>
                  ))}
                </div>

                {view === 'deck' && (
                  <DeckList
                    draft={draft}
                    hero={hero}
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
                    chosen={selection.listProps('deck')}
                    fixed={selection.listProps('kit')}
                  />
                )}
                {view === 'analysis' && <Analysis deck={deck} />}
                {view === 'hand' && <HandTester deck={deck} tags={draft.tags} />}
                {view === 'export' && <ExportPanel deck={deck} heroLabel={hero?.label ?? null} />}
              </section>
            </div>
          </>
        )}

        {!choosing && selection.preview && <HoverCard target={selection.preview} />}
      </div>
    </FitContext.Provider>
  );
};

export default Deckbuilder;
