import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AA_NORMAL_TEXT,
  MARATHON_PALETTE,
  PALETTE,
  blend,
  contrastRatio,
  parseHex,
  uiColorPairs,
} from './contrast';

const readSource = (relativePath: string): string =>
  readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

describe('contrast maths', () => {
  it('matches the WCAG reference extremes', () => {
    expect(contrastRatio(parseHex('#ffffff'), parseHex('#000000'))).toBeCloseTo(21, 5);
    expect(contrastRatio(parseHex('#777777'), parseHex('#777777'))).toBeCloseTo(1, 5);
  });

  it('expands three-digit hex', () => {
    expect(parseHex('#fff')).toEqual(parseHex('#ffffff'));
  });

  it('rejects values that are not colors', () => {
    expect(() => parseHex('nope')).toThrow();
  });

  it('flattens a translucent layer the way a browser composites it', () => {
    expect(blend(parseHex('#ffffff'), 0.5, parseHex('#000000'))).toEqual([128, 128, 128]);
  });
});

describe.each([
  ['standard', PALETTE, '../globals.css'],
  ['Marathon', MARATHON_PALETTE, '../marathon.css'],
] as const)('%s palette', (_, palette, stylesheet) => {
  it.each(uiColorPairs(palette))('$name meets its contrast minimum', ({ foreground, background, minimum }) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(minimum);
  });

  it('matches every color token declared in its stylesheet', () => {
    const declared = Object.fromEntries(
      Array.from(readSource(stylesheet).matchAll(/--color-([\w-]+):\s*([^;]+);/g), ([, name, value]) => [name, value]),
    );
    expect(declared).toEqual(palette);
  });
});

describe('stylesheets', () => {

  it('paints the page with the token the pairs are measured against', () => {
    expect(readSource('../globals.css')).toContain('background-color: var(--color-page);');
  });

  it('no longer uses the #e53e3e red that failed AA against white text', () => {
    const filterStyles = readSource('../components/filters/FilterOptions.module.css');

    expect(contrastRatio(parseHex('#ffffff'), parseHex('#e53e3e'))).toBeLessThan(AA_NORMAL_TEXT);
    expect(filterStyles).not.toContain('#e53e3e');
  });
});
