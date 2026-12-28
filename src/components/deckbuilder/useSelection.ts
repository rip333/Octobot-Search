import { useEffect, useRef, useState } from 'react';
import { PreviewSource, rowId } from './CardRow';
import { HoverTarget } from './HoverCard';

/** One line of a list. A card in several deck groups has several lines, and only one is selected. */
interface Selection { list: string; key: string }
interface Preview { target: HoverTarget; list: string }
type Previews = Record<PreviewSource, Preview | null>;
const NO_PREVIEW: Previews = { hover: null, focus: null, hold: null };

/** A card id from a list line's key: `group:id` for deck lines, the id itself elsewhere. */
export const idOfKey = (key: string): string => key.slice(key.lastIndexOf(':') + 1);

/** The selected row, or `null` when it is on another page or in a hidden panel. */
export const shownRow = ({ list, key }: Selection): HTMLElement | null => {
  const row = document.querySelector<HTMLElement>(`[data-row="${rowId(list, idOfKey(key))}"][data-selected]`);
  return row && (row.checkVisibility?.() ?? true) ? row : null;
};

/**
 * Which card is selected, which picture is shown and which card's tools are open.
 * `lists` holds the keys each list shows, in screen order: `pool`, `deck` and `kit`.
 */
export const useSelection = (lists: Record<string, string[]>, images: boolean) => {
  const [selected, setSelected] = useState<Selection | null>(null);
  const [previews, setPreviews] = useState<Previews>(NO_PREVIEW);
  const [openActions, setOpenActions] = useState<string | null>(null);

  const keysOf = (list: string): string[] => lists[list] ?? [];
  /** A selection the list no longer shows is no selection. */
  const current = selected && keysOf(selected.list).includes(selected.key) ? selected : null;
  const shownPreview = previews.hover ?? previews.hold ?? previews.focus;
  const preview = shownPreview && keysOf(shownPreview.list).some(key => idOfKey(key) === shownPreview.target.card.id) ? shownPreview.target : null;

  /** A row the keyboard moved to; focused once it has rendered as selected. */
  const focusRequest = useRef<string | null>(null);
  useEffect(() => {
    if (!current || focusRequest.current !== rowId(current.list, current.key)) return;
    focusRequest.current = null;
    // Only card images scroll, so only they may need to come into view.
    shownRow(current)?.querySelector('button')?.focus({ preventScroll: current.list === 'pool' && !images });
  }, [current, images]);

  /** A click on the name that is already held hides the picture; anything else shows it. */
  const previewFor = (list: string) => (target: HoverTarget | null, source: PreviewSource) => setPreviews(shown => {
    if (!target) return shown[source] === null ? shown : { ...shown, [source]: null };
    if (source === 'hold' && shown.hold?.target.card.id === target.card.id) return { ...shown, hold: null, focus: null };
    return { ...shown, [source]: { target, list } };
  });

  return {
    current,
    preview,
    openActions,
    setOpenActions,
    keysOf,
    clear: () => {
      setPreviews(NO_PREVIEW);
      setSelected(null);
      setOpenActions(null);
    },
    /** Puts away pictures and tools but keeps the selection. */
    closeExtras: () => {
      setPreviews(NO_PREVIEW);
      setOpenActions(null);
    },
    hidePreview: () => setPreviews(NO_PREVIEW),
    deselect: (list?: string) => setSelected(chosen => (list === undefined || chosen?.list === list ? null : chosen)),
    /** Selects a row and focuses it. */
    focusOn: (list: string, key: string) => {
      focusRequest.current = rowId(list, key);
      setSelected({ list, key });
    },
    /** Shows the picture until it is asked for again, or puts it away. */
    toggleHeld: (list: string, target: HoverTarget) => setPreviews(shown => ({
      ...shown, focus: null, hold: shown.hold?.target.card.id === target.card.id ? null : { target, list },
    })),
    listProps: (list: string) => ({
      selectedKey: current?.list === list ? current.key : null,
      onPreview: previewFor(list),
      onSelect: (key: string) => setSelected({ list, key }),
    }),
  };
};
