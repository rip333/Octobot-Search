import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CARD_HEIGHT, Table, counterPosition, halfSize } from '@/play/table';

/** `x` and `y` are where the table's origin sits inside the surface, in pixels. */
export interface View { x: number; y: number; zoom: number }
export interface Point { x: number; y: number }

const ZOOM = { min: 0.2, max: 2 };
const START_ZOOM = 0.8;
/** Room kept around an opened card, which reaches past the usual margin. */
const FIT_PADDING = 20;

const clampZoom = (zoom: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, zoom));

/** The view that shows every card and counter, as large as fits. */
const fittedView = (table: Table, width: number, height: number): View => {
  const { stacks, counters } = table;
  if (stacks.length === 0) return { x: width / 2, y: height / 2, zoom: START_ZOOM };
  const margin = CARD_HEIGHT * 0.65;
  // Counters too: status cards hang below their card, and any counter can lie on its own.
  const points = [
    ...stacks.map(stack => {
      const half = halfSize(table, stack);
      return { x: stack.x, y: stack.y, across: Math.max(margin, half.x + FIT_PADDING), down: Math.max(margin, half.y + FIT_PADDING) };
    }),
    ...counters.map(counter => ({ ...counterPosition(table, counter), across: margin, down: margin })),
  ];
  const left = Math.min(...points.map(({ x, across }) => x - across));
  const right = Math.max(...points.map(({ x, across }) => x + across));
  const top = Math.min(...points.map(({ y, down }) => y - down));
  const bottom = Math.max(...points.map(({ y, down }) => y + down));
  const zoom = Math.min(1.1, clampZoom(Math.min(width / (right - left), height / (bottom - top))));
  return { zoom, x: width / 2 - ((left + right) / 2) * zoom, y: height / 2 - ((top + bottom) / 2) * zoom };
};

/**
 * Zoom and pan for the play table. Attach `surface` to the element the table is
 * drawn in. The view fits the cards on arrival, after each `requestFit`, and on
 * resize until the player moves it themselves. `currentTable` returns the table
 * as of the last render, already current in layout effects.
 */
export const useTableView = (table: Table) => {
  const surface = useRef<HTMLDivElement>(null);
  const latest = useRef(table);
  // A layout effect, so fitting below already sees cards that were just added.
  useLayoutEffect(() => { latest.current = table; }, [table]);
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: START_ZOOM });
  const [fitRequest, setFitRequest] = useState(0);
  /** Whether the view is still the automatic one, so a resized table can fit its cards again. */
  const fitted = useRef(true);

  const zoomAt = useCallback((factor: number, at?: Point) => {
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds) return;
    fitted.current = false;
    const point = at ? { x: at.x - bounds.left, y: at.y - bounds.top } : { x: bounds.width / 2, y: bounds.height / 2 };
    setView(current => {
      const zoom = clampZoom(current.zoom * factor);
      const scale = zoom / current.zoom;
      return { zoom, x: point.x - (point.x - current.x) * scale, y: point.y - (point.y - current.y) * scale };
    });
  }, []);

  const fitView = useCallback(() => {
    const element = surface.current;
    if (!element) return;
    fitted.current = true;
    setView(fittedView(latest.current, element.clientWidth, element.clientHeight));
  }, []);

  useLayoutEffect(fitView, [fitRequest, fitView]);

  // The table changes size with the window and full screen. Fit again, or keep the player's own view centered.
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    let { clientWidth: width, clientHeight: height } = element;
    const observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = element;
      if (clientWidth === width && clientHeight === height) return;
      const dx = (clientWidth - width) / 2;
      const dy = (clientHeight - height) / 2;
      width = clientWidth;
      height = clientHeight;
      if (fitted.current) fitView();
      else setView(current => ({ ...current, x: current.x + dx, y: current.y + dy }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fitView]);

  // React attaches wheel listeners passively, which cannot stop the page scrolling.
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(Math.exp(-event.deltaY * 0.0015), { x: event.clientX, y: event.clientY });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  /** A point on the screen, in table units. */
  const toTable = (point: Point): Point => {
    const bounds = surface.current?.getBoundingClientRect();
    return { x: (point.x - (bounds?.left ?? 0) - view.x) / view.zoom, y: (point.y - (bounds?.top ?? 0) - view.y) / view.zoom };
  };

  /** The middle of what the player sees, in table units. */
  const viewCenter = (): Point => {
    const { clientWidth = 0, clientHeight = 0 } = surface.current ?? {};
    return { x: (clientWidth / 2 - view.x) / view.zoom, y: (clientHeight / 2 - view.y) / view.zoom };
  };

  const currentTable = useCallback(() => latest.current, []);

  /** The player panned: stop refitting on resize. */
  const release = () => { fitted.current = false; };

  return {
    surface, currentTable, view, setView, zoomAt, toTable, viewCenter, release,
    requestFit: () => setFitRequest(count => count + 1),
  };
};
