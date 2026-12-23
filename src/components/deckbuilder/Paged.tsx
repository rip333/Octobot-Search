import React, { createContext, useContext, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PageRange, clampPage, pageOf, paginate, rangeText } from '@/deck/paging';
import styles from './Deckbuilder.module.css';

/** Heights the stylesheet gives each kind of line, in pixels. Paging counts with these. */
export const LINE = { row: 44, heading: 30, pager: 36 } as const;

/** True when the page fits the screen: lists page to the space they have instead of scrolling. */
export const FitContext = createContext(false);

interface Size { width: number; height: number }

/** The size an element has now, kept current as the window or its neighbours change. 0 until measured. */
export const useSize = <T extends HTMLElement>(): [React.RefObject<T | null>, Size] => {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => setSize(current => (
      current.width === element.clientWidth && current.height === element.clientHeight
        ? current : { width: element.clientWidth, height: element.clientHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
};

/** Space from the top of an element to the bottom of the window, so it can end there. */
export const useRoomBelow = (element: React.RefObject<HTMLElement | null>, active: boolean): number | null => {
  const [room, setRoom] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!active) return undefined;
    const measure = () => {
      const top = element.current ? element.current.getBoundingClientRect().top + window.scrollY : 0;
      setRoom(Math.max(0, window.innerHeight - top));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [element, active]);
  return active ? room : null;
};

export interface PagerHandle {
  /** Turns the page and returns the keys it now shows, or `null` when there is no such page. */
  turn: (by: 1 | -1) => string[] | null;
}

interface PagedListProps<T> {
  items: readonly T[];
  keyOf: (item: T) => string;
  heightOf: (item: T) => number;
  render: (item: T) => React.ReactNode;
  /** Names the pager: "Pages of cards". */
  label: string;
  /** Shown beside the page controls, such as how many cards match. */
  summary?: React.ReactNode;
  /** Item to keep on screen: its page opens whenever it changes. */
  selectedKey?: string | null;
  /** Back to the first page whenever this changes, such as a new search. */
  resetKey?: string;
  /** Pixels a page may use when the screen is not fitted. Infinity shows everything. */
  fallback?: number;
  onPageChange?: () => void;
  listLabel?: string;
  className?: string;
  handle?: React.Ref<PagerHandle>;
}

interface Place { page: number; anchor: string | null; reset: string | undefined }

/**
 * A list that shows one page at a time, each page as long as the space allows.
 * Every item stays reachable with Previous and Next; nothing scrolls inside.
 */
export const PagedList = <T,>({
  items, keyOf, heightOf, render, label, summary, selectedKey = null, resetKey, fallback = Infinity, onPageChange, listLabel, className, handle,
}: PagedListProps<T>) => {
  const fit = useContext(FitContext);
  const [box, { height }] = useSize<HTMLDivElement>();
  const heights = useMemo(() => items.map(heightOf), [items, heightOf]);
  // Not measured on the first render, and drawing everything until then would freeze a long list.
  const space = fit ? height || fallback : fallback;
  const hasSummary = Boolean(summary);
  const pages: PageRange[] = useMemo(() => {
    const whole = paginate(heights, space);
    // Room for the page controls only when they show.
    return whole.length > 1 || hasSummary ? paginate(heights, space - LINE.pager) : whole;
  }, [heights, space, hasSummary]);

  const [place, setPlace] = useState<Place>({ page: 0, anchor: selectedKey, reset: resetKey });
  let { page } = place;
  if (place.reset !== resetKey) {
    page = 0;
    setPlace({ page, anchor: selectedKey, reset: resetKey });
  } else if (place.anchor !== selectedKey) {
    const index = selectedKey === null ? -1 : items.findIndex(item => keyOf(item) === selectedKey);
    if (index !== -1) page = pageOf(pages, index);
    setPlace({ page, anchor: selectedKey, reset: resetKey });
  }
  page = clampPage(pages, page);
  const [start, end] = pages[page];

  // A list that scrolls starts each page, and each new search, at its top.
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [page, resetKey]);

  const go = (next: number) => {
    setPlace(current => ({ ...current, page: next }));
    onPageChange?.();
  };
  useImperativeHandle(handle, () => ({
    turn: by => {
      const next = page + by;
      if (next < 0 || next >= pages.length) return null;
      go(next);
      const [from, to] = pages[next];
      return items.slice(from, to).map(keyOf);
    },
  }));

  return (
    <div ref={box} className={`${styles.paged} ${className ?? ''}`}>
      <ul ref={list} className={styles.list} aria-label={listLabel}>
        {items.slice(start, end).map(item => <React.Fragment key={keyOf(item)}>{render(item)}</React.Fragment>)}
      </ul>
      {(pages.length > 1 || summary) && (
        <nav className={styles.pager} aria-label={`Pages of ${label}`}>
          <span className={styles.pagerSummary}>{summary}</span>
          {pages.length > 1 && (
            <>
              <button type="button" aria-label={`Previous page of ${label}`} disabled={page === 0} onClick={() => go(page - 1)}>‹</button>
              <span>{rangeText([start, end], items.length)}</span>
              <button type="button" aria-label={`Next page of ${label}`} disabled={page === pages.length - 1} onClick={() => go(page + 1)}>›</button>
            </>
          )}
        </nav>
      )}
    </div>
  );
};
