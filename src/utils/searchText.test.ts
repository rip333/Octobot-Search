import { describe, expect, it } from 'vitest';
import {
  MAX_SEARCH_CHARACTERS,
  MAX_SEARCH_TOKENS,
  checkSearchText,
  normalizeSearchText,
  normalizeWithSource,
  normalizedSearchTokens,
} from './searchText';

describe('checkSearchText', () => {
  it.each(['', '   ', '"   "', '\t\n'])('treats %j as blank', text => {
    expect(checkSearchText(text)).toEqual({ status: 'blank' });
  });

  it('accepts text exactly at both limits', () => {
    expect(checkSearchText('a'.repeat(MAX_SEARCH_CHARACTERS)).status).toBe('valid');
    expect(checkSearchText(Array(MAX_SEARCH_TOKENS).fill('a').join(' ')).status).toBe('valid');
  });

  it('refuses text one past either limit and says what to do', () => {
    expect(checkSearchText('a'.repeat(MAX_SEARCH_CHARACTERS + 1)))
      .toMatchObject({ status: 'too-long', message: expect.stringContaining('200 or fewer') });
    expect(checkSearchText(Array(MAX_SEARCH_TOKENS + 1).fill('a').join(' ')))
      .toMatchObject({ status: 'too-long', message: expect.stringContaining('12 or fewer') });
  });

  it('counts characters rather than UTF-16 units, and a quoted phrase as one term', () => {
    expect(checkSearchText('😀'.repeat(MAX_SEARCH_CHARACTERS)).status).toBe('valid');
    expect(checkSearchText(`"${Array(20).fill('a').join(' ')}"`).status).toBe('valid');
  });

  it('trims but otherwise keeps accepted text intact', () => {
    expect(checkSearchText('  Spider  Man ')).toEqual({ status: 'valid', text: 'Spider  Man' });
  });
});

describe('normalization', () => {
  it.each([
    ['Spider-Man', 'spider man'],
    ['  SP//dr ', 'sp dr'],
    ['S.H.I.E.L.D.', 'shield'],
    ['Café', 'cafe'],
    ["T'Challa", 't challa'],
    ['Choose A. Then draw.', 'choose a then draw'],
    ['!!!', ''],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });

  it('maps every normalized character back to its source', () => {
    const source = '[S.H.I.E.L.D.] — Café 😀 ok';
    const { value, sourceIndexes } = normalizeWithSource(source);

    expect(sourceIndexes).toHaveLength(value.length);
    expect(source.slice(sourceIndexes[value.indexOf('ok')])).toBe('ok');
    expect(source.slice(sourceIndexes[value.indexOf('cafe')]).startsWith('Café')).toBe(true);
  });

  it('drops duplicate and punctuation-only terms', () => {
    expect(normalizedSearchTokens('Spider spider !!! "Iron Man"')).toEqual(['spider', 'iron man']);
  });
});
