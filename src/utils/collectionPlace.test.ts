import { describe, expect, it } from 'vitest';
import { placeOfCollection } from './collectionPlace';

const LISTS = {
  sets: [
    { Id: 'b', Name: 'Thor', Type: 'Hero Set' },
    { Id: 'c', Name: 'Rhino', Type: 'Villain Set' },
    { Id: 'a', Name: 'Hulk', Type: 'Hero Set' },
  ],
  packs: [
    { Id: 'p2', Name: 'The Green Goblin', Number: '2' },
    { Id: 'p1', Name: 'Core Set', Number: '1' },
  ],
  unofficialSets: [{ Id: 'x', Name: 'Angela', Type: 'Hero Set', Source: 'usi' as const }],
};
const EMPTY = { sets: [], packs: [], unofficialSets: [] };

describe('placeOfCollection', () => {
  it('names a set and steps only through its own group', () => {
    expect(placeOfCollection('si', 'b', LISTS)).toEqual({
      title: 'Thor',
      position: 2,
      total: 2,
      previous: { href: '/cards/si/a', name: 'Hulk' },
      next: undefined,
    });
  });

  it('keeps packs in release order', () => {
    expect(placeOfCollection('pi', 'p1', LISTS)).toMatchObject({ title: 'Core Set', next: { name: 'The Green Goblin' } });
  });

  it('knows classifications and types without any list', () => {
    expect(placeOfCollection('cl', 'Justice', EMPTY)).toMatchObject({ title: 'Justice cards', previous: { name: expect.any(String) } });
    expect(placeOfCollection('type', 'main scheme', EMPTY).title).toBe('Main Scheme cards');
  });

  it('never mixes official and unofficial sets', () => {
    expect(placeOfCollection('usi', 'x', LISTS)).toMatchObject({ title: 'Angela', total: 1 });
    expect(placeOfCollection('ms', 'x', LISTS).total).toBe(0);
  });

  it('says what kind of list it is when the name is unknown', () => {
    for (const filter of ['si', 'pi', 'usi', 'ms'] as const) {
      const place = placeOfCollection(filter, 'missing', LISTS);
      expect(place.title).toMatch(/^Cards in this /);
      expect([place.total, place.previous, place.next]).toEqual([0, undefined, undefined]);
    }
  });
});
