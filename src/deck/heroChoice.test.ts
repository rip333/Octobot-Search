import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HEROES, Hero, heroById } from '@/utils/cardCatalog';
import { heroNames } from './heroChoice';

const hero = (id: string) => heroById(id) as Hero;

describe('hero portraits', () => {
  it('has a small picture for every hero', () => {
    const files = readdirSync(path.join(process.cwd(), 'public', 'hero-portraits'));
    expect(files.sort()).toEqual(HEROES.map(({ id }) => `${id}.webp`).sort());
  });
});

describe('hero names', () => {
  it('tells apart heroes with the same name by their alter egos', () => {
    expect(heroNames(hero('spider_man'))).toEqual({ name: 'Spider-Man', alterEgo: 'Peter Parker' });
    expect(heroNames(hero('spider_man_morales'))).toEqual({ name: 'Spider-Man', alterEgo: 'Miles Morales' });
    expect(heroNames(hero('black_panther')).alterEgo).not.toBe(heroNames(hero('black_panther_shuri')).alterEgo);
  });
});
