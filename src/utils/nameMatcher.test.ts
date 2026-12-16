import { expect, it } from 'vitest';
import { nameMatcher } from './nameMatcher';

it('ignores case, punctuation, spaces, and accents', () => {
  expect(nameMatcher('spiderman')('Spider-Man (Miles Morales)')).toBe(true);
  expect(nameMatcher('SP//dr')('SP//dr')).toBe(true);
  expect(nameMatcher('m o d o k')('M.O.D.O.K.')).toBe(true);
  expect(nameMatcher('creme')('Crème')).toBe(true);
  expect(nameMatcher('rhino')('Thor')).toBe(false);
});

it('matches everything until there is something to look for', () => {
  expect(nameMatcher(' - ')('Thor')).toBe(true);
});
