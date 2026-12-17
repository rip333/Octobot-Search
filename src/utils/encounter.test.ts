import { expect, it } from 'vitest';
import type { CardSet } from '@/models/CardSet';
import {
  addRecommended, encounterFromIds, encounterGroups, modularCount, recommendedSets, setsOfEncounter, toggleModular, toggleVillain, villainLabel,
} from './encounter';

const set = (Id: string, Type: string, extra: Partial<CardSet> = {}): CardSet => ({ Id, Name: Id, Type: `${Type} Set`, ...extra });
const SETS = [
  set('Rhino', 'Villain', { Recommends: ['Bombs'], Modulars: 1 }),
  set('Press', 'Villain', { Recommends: ['Bombs', 'Arcade'], Modulars: 2 }),
  set('Shadows', 'Villain', { Requires: ['Protege', 'Hope'] }),
  set('unus1', 'Villain', { Name: 'Unus', Requires: ['Hope'] }),
  set('unus2', 'Villain', { Name: 'Unus', Requires: ['Bombs'] }),
  set('Arcade', 'Modular'), set('Bombs', 'Modular'), set('Hope', 'Modular'),
  set('Standard II', 'Modular'), set('Expert', 'Modular'), set('Protege', 'Special'), set('Thor', 'Hero'),
];
const find = (id: string) => SETS.find(({ Id }) => Id === id)!;
const ids = (...chosen: string[]) => encounterFromIds(SETS, chosen);

it('holds several villains: another joins, the same one leaves, and modular sets stay', () => {
  const second = toggleVillain(SETS, ids('Rhino', 'Arcade'), find('unus2'));
  expect(setsOfEncounter(second)).toEqual({ sets: ['Rhino', 'unus2', 'Arcade'], aside: ['Bombs'] });
  expect(setsOfEncounter(ids(...setsOfEncounter(second).sets))).toEqual(setsOfEncounter(second));
  expect(setsOfEncounter(toggleVillain(SETS, second, find('unus2')))).toEqual({ sets: ['Rhino', 'Arcade'], aside: [] });
});

it('combines what several villains require, recommend and count, each set once', () => {
  expect(setsOfEncounter(ids('Shadows', 'unus1')).aside).toEqual(['Protege', 'Hope']);
  const both = ids('Rhino', 'Press');
  expect(recommendedSets(SETS, both).map(({ Id }) => Id)).toEqual(['Bombs', 'Arcade']);
  expect([modularCount(both), modularCount(ids('Press', 'Shadows')), modularCount(ids('Shadows'))]).toEqual([3, 2, 0]);
  // One villain requires what the other only recommends.
  expect(recommendedSets(SETS, ids('Rhino', 'unus2'))).toEqual([]);
});

it('moves a chosen set aside when the next villain requires it, whatever its type', () => {
  expect(setsOfEncounter(toggleVillain(SETS, ids('Rhino', 'Hope', 'Arcade'), find('Shadows'))))
    .toEqual({ sets: ['Rhino', 'Shadows', 'Arcade'], aside: ['Protege', 'Hope'] });
});

it('toggles modular sets and adds recommended ones once', () => {
  const encounter = addRecommended(SETS, addRecommended(SETS, toggleModular(SETS, ids('Rhino'), find('Arcade'))));
  expect(setsOfEncounter(encounter).sets).toEqual(['Rhino', 'Arcade', 'Bombs']);
  expect(setsOfEncounter(toggleModular(SETS, encounter, find('Arcade'))).sets).toEqual(['Rhino', 'Bombs']);
});

it('ignores unknown sets and sets that are not part of an encounter', () => {
  expect(setsOfEncounter(ids('Thor', 'gone', 'Arcade'))).toEqual({ sets: ['Arcade'], aside: [] });
});

it('tells apart villains that share a name', () => {
  expect([find('unus1'), find('unus2'), find('Shadows')].map(villain => villainLabel(SETS, villain)))
    .toEqual(['Unus (Hope)', 'Unus (Bombs)', 'Shadows']);
});

it('lists recommended sets first, and Standard and Expert apart', () => {
  const groups = encounterGroups(SETS, recommendedSets(SETS, ids('Rhino')));
  expect(groups.modulars.map(({ Id }) => Id)).toEqual(['Bombs', 'Arcade', 'Hope']);
  expect(groups.difficulty.map(({ Id }) => Id)).toEqual(['Expert', 'Standard II']);
});
