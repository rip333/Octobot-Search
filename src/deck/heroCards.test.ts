import { describe, expect, it } from 'vitest';
import { HEROES, heroById } from '@/utils/cardCatalog';
import { heroSections } from './heroCards';

describe('heroSections', () => {
  it('shows both identity faces, the kit, the nemesis set and the obligation', () => {
    const sections = heroSections(heroById('spider_man')!);
    expect(sections.map(({ label }) => label)).toEqual(['Identity', 'Hero kit', 'Nemesis set', 'Obligation']);
    expect(sections[0].cards.map(({ image, name, type }) => [image, name, type]))
      .toEqual([['01001A', 'Spider-Man', 'Hero'], ['01001B', 'Peter Parker', 'Alter-Ego']]);
  });

  it('lists every hero with no card twice, so each can be selected by its ID', () => {
    for (const hero of HEROES) {
      const ids = heroSections(hero).flatMap(({ cards }) => cards.map(({ id }) => id));
      expect(new Set(ids).size, hero.label).toBe(ids.length);
    }
  });
});
