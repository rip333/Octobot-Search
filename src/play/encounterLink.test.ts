import { describe, expect, it } from 'vitest';
import { MAX_ENCOUNTER_SETS, encounterLink, readEncounter } from './encounterLink';
import { parseImportLink } from './importCards';

const id = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const many = (count: number) => Array.from({ length: count }, (_, index) => id(index));

describe('encounter links', () => {
  it.each([
    { sets: [id(1), id(2)], aside: [id(3)] },
    { sets: [id(1)], aside: [] },
    { sets: many(MAX_ENCOUNTER_SETS), aside: [] },
  ])('are read back by the importer as written', encounter => {
    expect(parseImportLink(`https://octobot.example${encounterLink(encounter)}`)).toEqual({ kind: 'encounter', ...encounter });
  });

  it('drops repeats, and a set kept aside is not also shuffled in', () => {
    expect(readEncounter({ sets: `${id(1)},${id(1)},${id(2).toUpperCase()},${id(3)}`, aside: id(3) }))
      .toEqual({ sets: [id(1), id(2)], aside: [id(3)] });
  });

  it.each([
    '/encounter', '/encounter?sets=', '/encounter?sets=rhino', `/encounter?sets=${id(1)},x"|o:"false`,
    `/encounter?aside=${id(1)}`, `/encounter?sets=${many(MAX_ENCOUNTER_SETS + 1).join(',')}`, `/encounter/x?sets=${id(1)}`,
  ])('refuses %s', link => expect(parseImportLink(link)).toBe('unknown'));
});
