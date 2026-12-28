/**
 * WCAG 2.1 relative-luminance contrast, used to catch palette regressions.
 *
 * Colors are given as hex; translucent layers are flattened with `blend` first,
 * because contrast is a property of what the eye actually sees.
 */

import { CARD_CLASSIFICATIONS } from './cardVocabulary';

export type Rgb = readonly [number, number, number];

export const parseHex = (hex: string): Rgb => {
  const normalized = hex.replace('#', '').trim();
  const expanded = normalized.length === 3
    ? normalized.split('').map(character => character + character).join('')
    : normalized;

  if (!/^[0-9a-f]{6}$/i.test(expanded)) {
    throw new Error(`Not a hex color: ${hex}`);
  }

  return [
    Number.parseInt(expanded.slice(0, 2), 16),
    Number.parseInt(expanded.slice(2, 4), 16),
    Number.parseInt(expanded.slice(4, 6), 16),
  ];
};

/** Flattens `foreground` at `alpha` over `background`, as a browser would. */
export const blend = (foreground: Rgb, alpha: number, background: Rgb): Rgb => [
  Math.round(foreground[0] * alpha + background[0] * (1 - alpha)),
  Math.round(foreground[1] * alpha + background[1] * (1 - alpha)),
  Math.round(foreground[2] * alpha + background[2] * (1 - alpha)),
];

const channelLuminance = (channel: number): number => {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

export const relativeLuminance = ([r, g, b]: Rgb): number =>
  0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);

export const contrastRatio = (a: Rgb, b: Rgb): number => {
  const luminanceA = relativeLuminance(a);
  const luminanceB = relativeLuminance(b);
  const [lighter, darker] = luminanceA > luminanceB
    ? [luminanceA, luminanceB]
    : [luminanceB, luminanceA];

  return (lighter + 0.05) / (darker + 0.05);
};

/** WCAG AA: 4.5:1 for body text, 3:1 for large text and UI boundaries. */
export const AA_NORMAL_TEXT = 4.5;
export const AA_LARGE_TEXT = 3;

/**
 * The color tokens in `src/globals.css`, by the name after `--color-`.
 * The contrast test compares this with the stylesheet, so neither can drift.
 */
export const PALETTE = {
  page: '#001126',
  surface: '#071f3d',
  rule: '#23426b',
  pill: '#10305a',
  'pill-border': '#31588a',
  text: '#f1f6fb',
  'text-muted': '#a9bdd3',
  accent: '#8fd8f0',
  'on-accent': '#001126',
  action: '#cf1620',
  'action-hover': '#a90f18',
  'on-action': '#ffffff',
  notice: '#ffd873',
  field: '#ffffff',
  'on-field': '#14202e',
  'field-hint': '#566575',
  focus: '#ffffff',
  'control-border': '#6b7c93',
  table: '#0b1c33',
  'pile-near': '#51647f',
  'pile-far': '#33465f',
} as const;

type Palette = Record<keyof typeof PALETTE, string>;

/** The same tokens in `src/marathon.css`. */
export const MARATHON_PALETTE: Palette = {
  page: '#000000',
  surface: '#111111',
  rule: '#3a3a3a',
  pill: '#1b1b1b',
  'pill-border': '#5c5c5c',
  text: '#ffffff',
  'text-muted': '#b6b7be',
  accent: '#c0fe04',
  'on-accent': '#000000',
  action: '#5300ff',
  'action-hover': '#3d00bd',
  'on-action': '#ffffff',
  notice: '#f24723',
  field: '#d7d7d7',
  'on-field': '#000000',
  'field-hint': '#4a4a4a',
  focus: '#ffffff',
  'control-border': '#7a7a7a',
  table: '#0a0a0a',
  'pile-near': '#7a7a7a',
  'pile-far': '#4a4a4a',
};

const pair = (
  palette: Palette,
  name: string,
  foreground: keyof typeof PALETTE,
  background: keyof typeof PALETTE,
  minimum: number = AA_NORMAL_TEXT,
) => ({ name, foreground: parseHex(palette[foreground]), background: parseHex(palette[background]), minimum });

/**
 * Every foreground/background pair the UI declares, so a palette edit that
 * breaks contrast fails a test rather than shipping.
 *
 * Each entry names the stylesheet it mirrors; update both together.
 */
export const uiColorPairs = (palette: Palette): ReadonlyArray<{
  name: string;
  foreground: Rgb;
  background: Rgb;
  minimum: number;
}> => [
  pair(palette, 'body text on page background (globals.css)', 'text', 'page'),
  pair(palette, 'muted text: group counts, match excerpts, card facts (several modules)', 'text-muted', 'page'),
  pair(palette, 'filter hint on the panel (FilterOptions.module.css .filterHint)', 'text-muted', 'surface'),
  pair(palette, 'filter group label on the panel (FilterOptions.module.css .filterGroupLabel)', 'text', 'surface'),
  pair(palette, 'missing-art card name (CardImage.module.css .fallback)', 'text', 'surface'),
  pair(palette, 'pill label (Shared.module.css .pill, FilterOptions.module.css .chip)', 'text', 'pill'),
  pair(palette, 'filter button chevron (FilterOptions.module.css .chevron)', 'text-muted', 'pill'),
  pair(palette, 'pill label under the pointer (Shared.module.css .pill:hover)', 'on-action', 'action'),
  pair(palette, 'pill label while pressed (Shared.module.css .pill:active)', 'on-action', 'action-hover'),
  pair(palette, 'selected chip, printing, and source (FilterOptions, CardDisplay, Browse)', 'on-accent', 'accent'),
  pair(palette, 'text links: jump row, footer, clear all', 'accent', 'page'),
  pair(palette, 'search button (SearchBar.module.css .searchButton)', 'on-action', 'action'),
  pair(palette, 'search text (SearchBar.module.css input)', 'on-field', 'field'),
  pair(palette, 'search placeholder (SearchBar.module.css ::placeholder)', 'field-hint', 'field'),
  pair(palette, 'notices (Browse .unavailable, search .fallbackNotice, SearchBar .problem)', 'notice', 'page'),
  pair(palette, 'focus ring against page background', 'focus', 'page', AA_LARGE_TEXT),
  pair(palette, 'focus ring against the filter panel', 'focus', 'surface', AA_LARGE_TEXT),
  pair(palette, 'selected chip against the filter panel', 'accent', 'surface', AA_LARGE_TEXT),
  ...CARD_CLASSIFICATIONS.map(({ name, color }) => ({
    name: `${name} pill border against the page (Shared.module.css .aspectPill)`,
    foreground: parseHex(color),
    background: parseHex(palette.page),
    minimum: AA_LARGE_TEXT,
  })),
];
