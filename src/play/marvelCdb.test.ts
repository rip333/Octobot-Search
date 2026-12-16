import { describe, expect, it } from 'vitest';
import { parseMarvelCdbDeck } from '@/api/marvelcdb';
import raw from '@/data/card-catalog.json';
import { readDecklist } from '@/deck/deckText';
import { HEROES, catalogCard } from '@/utils/cardCatalog';
import { cardCount, mergeEntries, parseImportLink, pilesForHero, pilesFromMarvelCdb } from './importCards';

/** Deck 1306575 as MarvelCDB exported it and as its API returned it, 2026-12-16. */
const TEXT = `Iron Fist - Punch

Iron Fist
Packs: From Ms. Marvel to Iron Fist

Upgrades
1x Martial Prowess (Hulk)
3x Fluid Motion (Nova)
1x Flow of Battle (Elektra)
1x Book of the Iron Fist (Iron Fist)
1x Channel the Iron Fist (Iron Fist)
1x Embody the Dragon (Iron Fist)
1x Feel the Flow (Iron Fist)
1x Keep 'Em Coming (Iron Fist)
1x Redirect Chi (Iron Fist)
3x Death by a Thousand Cuts (Iron Fist)

Events
3x Combo Move (Elektra)
3x Nerve Strike (Elektra)
3x Deep Breathing (Iron Fist)
1x Dragon Punch (Iron Fist)
2x Fists of Fury (Iron Fist)
2x The Way of Things (Iron Fist)
3x Punch, Reverse Punch (Iron Fist)
3x Melee (Ms. Marvel)

Support
1x Lei Kung (Iron Fist)

Resource
2x Aggressive Energy (Mutant Genesis)


Allies
1x Ironheart (Wasp)
1x Sunfire (Wolverine)


Player Side Scheme
1x Keep Up the Pressure (Iceman)
`;
const DECK = {
  hero_code: '64001a',
  slots: {
    '05030': 3, 10018: 1, 13018: 1, 28016: 3, 32047: 2, 35014: 1, 46018: 1, 63017: 3, 63019: 3, 63020: 1, 64002: 3, 64003: 1,
    64004: 2, 64005: 2, 64006: 1, 64007: 1, 64008: 1, 64009: 1, 64010: 1, 64011: 1, 64012: 1, 64023: 3, 64030: 3,
  },
};
const fromText = (text: string) => {
  const { lines, heroId } = readDecklist(text);
  expect(lines.filter(({ matches }) => matches.length !== 1).map(({ name }) => name)).toEqual([]);
  return { heroId, entries: mergeEntries(lines.map(({ matches, copies }) => ({ card: matches[0], copies }))) };
};

const packOf = (id: string) => Object.entries(raw.packs).find(([, codes]) => codes.includes(id.slice(0, 2)))![0];

describe('a MarvelCDB deck', () => {
  it('gives the same cards from its text export and its link', () => {
    const { heroId, entries } = fromText(TEXT);
    expect(heroId).toBe('iron_fist');
    const counts = Object.fromEntries(entries.map(({ card, copies }) => [card.id, copies]));
    expect(counts).toEqual(Object.fromEntries(Object.entries(DECK.slots).map(([code, copies]) => [catalogCard(code)!.id, copies])));

    const pasted = pilesForHero(heroId, entries);
    const { payload, unknown } = pilesFromMarvelCdb(parseMarvelCdbDeck(DECK));
    expect(unknown).toBe(0);
    const codes = (piles: typeof payload.piles) => piles.map(pile => pile.cards.map(({ code }) => code).sort());
    expect(codes(pasted.piles)).toEqual(codes(payload.piles));
    // The identity, the 40-card deck, then the obligation and nemesis set.
    expect(payload.piles[0].cards).toEqual([{ code: 'official:64001A', faceUp: false }]);
    expect(payload.piles.find(pile => pile.deck)?.cards).toHaveLength(40);
    expect(payload.piles.filter(pile => pile.side === 'encounter')).toHaveLength(2);
    expect(cardCount(pasted)).toBe(cardCount(payload));
  });

  it.each(HEROES.map(hero => [hero.label, hero] as const))('reads the own cards of %s from an export', (_, hero) => {
    const name = hero.setAside.find(card => card.type === 'Hero')!.name;
    const lines = hero.kit.map(card => `${card.copies}x ${card.name} (${packOf(card.id)})`);
    const { heroId, entries } = fromText([`My deck`, name, 'Packs: Any', 'Events', ...lines].join('\n'));
    expect(heroId).toBe(hero.id);
    expect(entries.map(({ card, copies }) => [card.id, copies]).sort())
      .toEqual(mergeEntries(hero.kit.map(card => ({ card, copies: card.copies }))).map(({ card, copies }) => [card.id, copies]).sort());
  });

  it('reads a list copied without its header, and still never guesses', () => {
    const { lines, heroId } = readDecklist('Allies\n1x Nick Fury (Core Set)\n1x Nick Fury\n1x Nick Fury (No Such Pack)');
    expect(heroId).toBeNull();
    expect(lines.map(({ matches }) => matches.length)).toEqual([1, 3, 0]);
  });

  it('reports cards the catalog does not know', () => {
    expect(pilesFromMarvelCdb({ heroCode: '64001a', slots: { '05030': 1, 89999: 2 } }).unknown).toBe(1);
  });

  it.each([null, {}, { hero_code: '64001a', slots: { '../x': 1 } }, { hero_code: '64001a', slots: { '05030': 'many' } }])(
    'refuses an unexpected answer: %j', value => expect(() => parseMarvelCdbDeck(value)).toThrow());

  it.each([
    ['https://marvelcdb.com/deck/view/1306575?deck_name=Iron%20Fist%20-%20Punch', { kind: 'marvelcdb', list: 'deck', id: '1306575' }],
    ['https://marvelcdb.com/decklist/view/1/black-panther-1.0', { kind: 'marvelcdb', list: 'decklist', id: '1' }],
    ['https://marvelcdb.com/card/01084', 'unknown'],
    ['https://marvelcdb.com/deck/view/..%2Fcards', 'unknown'],
    ['https://marvelcdb.com.example.com/deck/view/1', 'unknown'],
  ])('reads the link %s', (text, expected) => expect(parseImportLink(text)).toEqual(expected));
});
