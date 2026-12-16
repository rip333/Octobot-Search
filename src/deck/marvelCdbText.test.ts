import { describe, expect, it } from 'vitest';
import { DECK_POOL, HEROES } from '@/utils/cardCatalog';
import { Deck, EMPTY_DECK } from './deck';
import { formatMarvelCdbText } from './marvelCdbText';

const deck = (heroId: string | null, cards: Record<string, number> = {}): Deck => ({ ...EMPTY_DECK, heroId, cards });

describe('text for the MarvelCDB import', () => {
  it('starts with the hero, lists the hero\'s own cards, and names every pack', () => {
    const dropKick = DECK_POOL.find(card => card.name === 'Drop Kick')!;
    const { text, leftOut } = formatMarvelCdbText(deck('spider_man', { [dropKick.id]: 3 }));
    const lines = text.split('\n');
    expect(lines[0]).toBe('Spider-Man (Core Set)');
    expect(lines).toContain('2x Backflip (Core Set)');
    expect(lines.at(-1)).toMatch(/^3x Drop Kick \(.+\)$/);
    expect(leftOut).toEqual([]);
  });

  it('is empty without a hero, which the import requires', () => {
    expect(formatMarvelCdbText(deck(null, { '01084': 1 })).text).toBe('');
  });

  it('leaves out cards the import would mistake for another, and says which', () => {
    const { text, leftOut } = formatMarvelCdbText(deck('black_panther', { 27049: 1 }));
    expect(text.match(/Wakanda Forever!/g)).toHaveLength(1);
    expect(text).not.toContain('Spider-Man');
    expect(leftOut.map(({ card, copies }) => [card.id, copies]))
      .toEqual([['01043B', 1], ['01043C', 1], ['01043D', 2], ['27049', 1]]);
  });

  it('never repeats a line for any hero, because the import keeps only the last one', () => {
    for (const hero of HEROES) {
      const names = formatMarvelCdbText(deck(hero.id)).text.split('\n').slice(1).map(line => line.replace(/^\d+x /, ''));
      expect(new Set(names).size, hero.label).toBe(names.length);
      for (const name of names) expect(name).not.toContain('(undefined)');
    }
  });
});
