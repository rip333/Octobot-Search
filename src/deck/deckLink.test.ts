import { describe, expect, it } from 'vitest';
import { DECK_POOL, HEROES } from '@/utils/cardCatalog';
import { EMPTY_DECK } from './deck';
import { deckLink, readDeckLink } from './deckLink';

const open = (link: string) => readDeckLink(Object.fromEntries(new URL(link, 'https://octobot.invalid').searchParams));

describe('deck links', () => {
  it('reads back every hero and every card a deck may hold', () => {
    for (const hero of HEROES) {
      const deck = { ...EMPTY_DECK, heroId: hero.id };
      expect(open(deckLink(deck))).toEqual({ deck, unknown: 0 });
    }
    for (let start = 0; start < DECK_POOL.length; start += 40) {
      const cards = Object.fromEntries(DECK_POOL.slice(start, start + 40).map((card, index) => [card.id, (index % 3) + 1]));
      expect(open(deckLink({ ...EMPTY_DECK, cards }))).toEqual({ deck: { ...EMPTY_DECK, cards }, unknown: 0 });
    }
  });

  it('writes the same link whatever order the cards were added in', () => {
    expect(deckLink({ ...EMPTY_DECK, heroId: 'jubilee', cards: { '01090': 1, '01088': 2 } }))
      .toBe('/deckbuilder?hero=jubilee&cards=01088x2,01090');
    expect(deckLink(EMPTY_DECK)).toBe('/deckbuilder');
  });

  it('counts what it does not know, and never takes a hero kit or encounter card as a choice', () => {
    expect(readDeckLink({ hero: 'nobody', cards: '01088,99999,<b>,01002,01088x0' }))
      .toEqual({ deck: { ...EMPTY_DECK, cards: { '01088': 1 } }, unknown: 5 });
    expect(readDeckLink({})).toBeNull();
    expect(readDeckLink({ hero: ['jubilee', 'cable'], cards: ['01088'] })).toBeNull();
  });
});
