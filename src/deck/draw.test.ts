import { describe, expect, it } from 'vitest';
import { CatalogCard, catalogCard, heroById } from '@/utils/cardCatalog';
import { EMPTY_DECK, chooseHero, setCopies } from './deck';
import { PhysicalCopy, chanceOfAtLeastOne, countHits, drawPile, drawSample, replaceCards, shuffle } from './draw';

const card = (id: string) => catalogCard(id) as CatalogCard;
/** A fixed sequence, so a shuffle is repeatable. */
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const spidey = setCopies(chooseHero(EMPTY_DECK, 'spider_man'), card('01087'), 3);
const keysOf = (copies: PhysicalCopy[]) => copies.map(({ key }) => key).sort();

describe('the draw pile', () => {
  it('holds one entry per physical copy, without identities or cards set aside', () => {
    const pile = drawPile(spidey);
    const hero = heroById('spider_man')!;
    const kitCopies = hero.kit.filter(kit => !kit.permanent && !kit.setup).reduce((sum, kit) => sum + kit.copies, 0);
    expect(pile).toHaveLength(kitCopies + 3);
    expect(pile.some(({ card: drawn }) => drawn.type === 'Hero' || drawn.type === 'Alter-Ego')).toBe(false);
    expect(new Set(pile.map(({ key }) => key)).size).toBe(pile.length);
    expect(pile.filter(({ card: drawn }) => drawn.id === '01087')).toHaveLength(3);
  });

  it('keeps an extra deck separate', () => {
    const withExtra = ['spider_ham', 'ghost_spider', 'sp_dr', 'ironheart', 'nova'].map(heroById).find(hero => hero && hero.extraDeck.length > 0)
      ?? heroById(['spider_man'][0]);
    const pile = drawPile(chooseHero(EMPTY_DECK, withExtra!.id));
    const extra = new Set(withExtra!.extraDeck.map(({ id }) => id));
    expect(pile.some(({ card: drawn }) => extra.has(drawn.id))).toBe(false);
  });

  it('is empty without a hero or cards', () => {
    expect(drawPile(EMPTY_DECK)).toEqual([]);
  });
});

describe('sampling a hand', () => {
  it('draws deterministically with a fixed shuffle and conserves every copy', () => {
    const pile = drawPile(spidey);
    const a = drawSample(pile, 6, seeded(7));
    const b = drawSample(pile, 6, seeded(7));
    expect(keysOf(a.hand)).toEqual(keysOf(b.hand));
    expect(a.hand).toHaveLength(6);
    expect(keysOf([...a.hand, ...a.library])).toEqual(keysOf(pile));
  });

  it('reports a pile too small for the hand', () => {
    const tiny = drawPile(setCopies(EMPTY_DECK, card('01087'), 2));
    const sample = drawSample(tiny, 5, seeded());
    expect(sample.hand).toHaveLength(2);
    expect(sample.short).toBe(3);
  });

  it('replaces discards from the remaining pile before returning them, once', () => {
    const pile = drawPile(spidey);
    const sample = drawSample(pile, 5, seeded(3));
    const discard = sample.hand.slice(0, 2).map(({ key }) => key);
    const next = replaceCards(sample, discard, seeded(4));
    expect(next.hand).toHaveLength(5);
    expect(next.hand.some(({ key }) => discard.includes(key))).toBe(false);
    expect(next.hand.slice(3).map(({ key }) => key)).toEqual(sample.library.slice(0, 2).map(({ key }) => key));
    expect(keysOf([...next.hand, ...next.library])).toEqual(keysOf(pile));
    expect(replaceCards(next, next.hand.slice(0, 1).map(({ key }) => key))).toBe(next);
    expect(sample.hand).toHaveLength(5);
  });

  it('notes when the pile cannot replace every discard', () => {
    const tiny = drawPile(setCopies(EMPTY_DECK, card('01087'), 3));
    const sample = drawSample(tiny, 3, seeded());
    const next = replaceCards(sample, sample.hand.map(({ key }) => key), seeded());
    expect(next.hand).toHaveLength(0);
    expect(next.short).toBe(3);
    expect(next.library).toHaveLength(3);
  });

  it('shuffles without losing or adding anything', () => {
    expect(shuffle([1, 2, 3, 4], seeded()).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('opening odds', () => {
  it('gives 70% for 2 hits among 5 drawing 2', () => {
    expect(chanceOfAtLeastOne(5, 2, 2).chance).toBeCloseTo(0.7, 10);
  });

  it('handles zero hits, all hits and impossible draws', () => {
    expect(chanceOfAtLeastOne(40, 0, 6).chance).toBe(0);
    expect(chanceOfAtLeastOne(40, 40, 6).chance).toBe(1);
    expect(chanceOfAtLeastOne(40, 3, 0).chance).toBe(0);
    expect(chanceOfAtLeastOne(5, 2, 6).chance).toBeNull();
    expect(chanceOfAtLeastOne(5, 6, 2).chance).toBeNull();
  });

  it('matches a known deck figure', () => {
    // Three copies in forty, drawing six: 1 - C(37,6)/C(40,6).
    expect(chanceOfAtLeastOne(40, 3, 6).chance).toBeCloseTo(1 - 2324784 / 3838380, 10);
  });

  it('counts a copy once when it matches two choices', () => {
    const pile = drawPile(spidey);
    const hits = countHits(pile, drawn => drawn.id === '01087' || drawn.type === 'Event');
    const events = countHits(pile, drawn => drawn.type === 'Event');
    expect(hits).toBe(events + (card('01087').type === 'Event' ? 0 : 3));
  });
});
