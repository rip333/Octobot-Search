import { describe, expect, it } from 'vitest';
import { Hero, heroById } from '@/utils/cardCatalog';
import { PORTRAIT_SIDE, findHeroes, heroNames, portraitOf, portraitPlacement } from './heroChoice';

const hero = (id: string) => heroById(id) as Hero;

describe('hero portraits', () => {
  it('takes a centered 515-pixel square from the top of the hero side', () => {
    const portrait = portraitOf(hero('spider_man'));
    expect(portrait.image).toBe(hero('spider_man').setAside.find(card => card.type === 'Hero')!.image);
    expect(portrait.x).toBe(97.5);
    expect(PORTRAIT_SIDE).toBe(515);
    expect(portraitPlacement(portrait)).toEqual({ width: '137.864%', left: '-18.932%', top: '0%' });
  });

  it('moves the square only within the card', () => {
    expect(portraitOf(hero('spider_man'), { spider_man: 40 }).x).toBe(40);
    expect(portraitOf(hero('spider_man'), { spider_man: -10 }).x).toBe(0);
    expect(portraitOf(hero('spider_man'), { spider_man: 999 }).x).toBe(195);
  });

  it('uses the first hero side of a hero with several forms', () => {
    const ironheart = hero('ironheart');
    expect(portraitOf(ironheart).image).toBe(ironheart.setAside.find(card => card.type === 'Hero')!.image);
  });
});

describe('finding a hero', () => {
  it('tells apart heroes with the same name by their alter egos', () => {
    expect(heroNames(hero('spider_man'))).toEqual({ name: 'Spider-Man', alterEgo: 'Peter Parker' });
    expect(heroNames(hero('spider_man_morales'))).toEqual({ name: 'Spider-Man', alterEgo: 'Miles Morales' });
    expect(heroNames(hero('black_panther')).alterEgo).not.toBe(heroNames(hero('black_panther_shuri')).alterEgo);
  });

  it('matches the hero name and the alter ego', () => {
    const ids = (query: string) => findHeroes(query).map(({ id }) => id);
    expect(ids('spider-man')).toEqual(expect.arrayContaining(['spider_man', 'spider_man_morales']));
    expect(ids('miles')).toEqual(['spider_man_morales']);
    expect(ids('shuri')).toEqual(['black_panther_shuri']);
    expect(ids('panther tchalla').length + ids("t'challa").length).toBeGreaterThan(0);
    expect(ids('nobody at all')).toEqual([]);
    expect(findHeroes('').length).toBeGreaterThan(50);
  });
});
