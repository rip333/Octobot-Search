/**
 * Pages sized to the space a list really has, so a desktop screen shows whole
 * pages instead of a scrolling list. Measured in pixels by the caller.
 */

/** The first item of a page and one past its last. */
export type PageRange = readonly [start: number, end: number];

/**
 * Splits items of known heights into pages that each fit `available` pixels.
 * Every page holds at least one item, so nothing is ever unreachable. With no
 * measurement yet (0, negative or not finite) everything is one page.
 */
export const paginate = (heights: readonly number[], available: number): PageRange[] => {
  if (heights.length === 0) return [[0, 0]];
  if (!Number.isFinite(available) || available <= 0) return [[0, heights.length]];
  const pages: PageRange[] = [];
  let start = 0;
  let used = 0;
  heights.forEach((height, index) => {
    if (index > start && used + height > available) {
      pages.push([start, index]);
      start = index;
      used = 0;
    }
    used += height;
  });
  pages.push([start, heights.length]);
  return pages;
};

/** The page holding item `index`; the last page when it is past the end. */
export const pageOf = (pages: readonly PageRange[], index: number): number => {
  const found = pages.findIndex(([start, end]) => index >= start && index < end);
  return found === -1 ? Math.max(0, pages.length - 1) : found;
};

/** A page number kept inside the pages there are. */
export const clampPage = (pages: readonly PageRange[], page: number): number =>
  Math.max(0, Math.min(page, pages.length - 1));

/** "21–40 of 344", or "None" for an empty list. */
export const rangeText = ([start, end]: PageRange, total: number): string =>
  (total === 0 ? 'None' : `${start + 1}–${end} of ${total}`);
