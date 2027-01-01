import { describe, expect, it } from 'vitest';
import {
  DECK_POOL, HEROES, catalogCard, catalogCardsNamed, copiesOfPrinting, foldOutOf, heroById, sidesAreOneCard, startsAside,
} from './cardCatalog';

const copiesIn = (cards: Array<{ copies: number }>) => cards.reduce((sum, card) => sum + card.copies, 0);

describe('card catalog', () => {
  it('gives every hero an identity, an obligation, a nemesis set and a 15-card kit', () => {
    expect(HEROES.length).toBeGreaterThanOrEqual(71);
    for (const hero of HEROES) {
      expect(hero.setAside.length, hero.label).toBeGreaterThan(0);
      expect(hero.obligations.length, hero.label).toBeGreaterThan(0);
      expect(hero.nemesis.length, hero.label).toBeGreaterThan(0);
      // Rogue and Valkyrie have a sixteenth card that starts set aside.
      expect(copiesIn(hero.kit), hero.label).toBe(['rogue', 'valk'].includes(hero.id) ? 16 : 15);
    }
  });

  it('labels heroes who share a name differently', () => {
    const labels = HEROES.map(hero => hero.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toContain('Spider-Man (Miles Morales)');
  });

  it('keeps hero, encounter and reprinted cards out of the deck pool', () => {
    expect(DECK_POOL.length).toBeGreaterThanOrEqual(799);
    expect(DECK_POOL.filter(card => card.reprintOf || card.set || card.aspect === 'Encounter')).toEqual([]);
  });

  it('resolves a reprint to its original', () => {
    expect(catalogCard('16015')?.id).toBe('01079');
    expect(catalogCard('nope')).toBeNull();
  });

  it('handles cards whose Cerebro ID adds a side letter', () => {
    expect(catalogCard('26002')).toMatchObject({ image: '26002A', back: '26002B', backName: 'Dense' });
    expect(catalogCard('63012')).toMatchObject({ image: '63012A', back: null, copies: 2 });
  });

  it.each([
    'groot', 'rocket', 'colossus', 'shadowcat', 'cyclops', 'phoenix', 'wolverine', 'storm', 'gambit', 'rogue',
  ])('shows the hero side of %s, whose A side is the alter-ego in Cerebro', id => {
    const identity = heroById(id)!.setAside.find(card => card.type === 'Hero')!;
    expect(identity.image).toMatch(/B$/);
    expect(identity).toMatchObject({ backType: 'Alter-Ego', back: identity.image.replace(/B$/, 'A') });
  });

  it('never shows one image on both sides of a card', () => {
    const sided = HEROES.flatMap(hero => [...hero.setAside, ...hero.kit]).filter(card => card.back);
    expect(sided.filter(card => card.image === card.back)).toEqual([]);
  });

  it.each([
    ['01099', 2, 'a normal encounter card'],
    ['01144A', 1, 'one of three cards MarvelCDB also totals as 01144'],
    ['65010', 2, 'a card too new for MarvelCDB'],
    ['99999', 1, 'an unknown card'],
  ])('counts %s as %i: %s', (id, copies) => {
    expect(copiesOfPrinting(id)).toBe(copies);
  });

  it('knows which lettered cards are separate cards', () => {
    expect(sidesAreOneCard('01001')).toBe(true);
    expect(sidesAreOneCard('01043')).toBe(false);
  });

  it('keeps special decks and permanents apart from the hero kit', () => {
    expect(heroById('doctor_strange')?.extraDeck.length).toBe(5);
    expect(heroById('spider_man')?.extraDeck).toEqual([]);
    expect(startsAside('43002')).toBe(true);
    expect(startsAside('58031')).toBe(true);
  });

  it('keeps the dots of an initialism in a trait', () => {
    expect(catalogCard('01084')?.traits).toEqual(['S.H.I.E.L.D.', 'Spy']);
  });

  it('finds every card that shares a name', () => {
    expect(catalogCardsNamed('nick fury').length).toBe(3);
    expect(catalogCardsNamed('Drop Kick').length).toBe(1);
  });
});

it('knows which cards open, and keeps their third side out of the list of cards', () => {
  expect(foldOutOf('42001')).toEqual({ id: '42001C', name: 'Archangel', width: 1430, height: 1030 });
  expect(foldOutOf('12001')).toMatchObject({ width: 1030, height: 1430 });
  expect(foldOutOf('01043')).toBeNull();
  expect(catalogCard('42001C')).toBeNull();
});
