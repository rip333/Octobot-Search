import { describe, expect, it } from 'vitest';
import { makeCard } from '@/__tests__/support/makeCard';
import { EMPTY_DECK } from '@/deck/deck';
import { HEROES, catalogCard } from '@/utils/cardCatalog';
import { buildPiles, cardCount, cardsFromDecklist, cardsFromPage, parseImportLink, pilesFromDeck, pilesFromEncounter } from './importCards';

const SET = '25ab9c3e-d172-4501-87b6-40e3768cb267';
const printing = (ArtificialId: string, SetId = SET) =>
  ({ ArtificialId, PackId: 'pack', PackNumber: '', SetNumber: '', SetId, UniqueArt: false });

describe('parseImportLink', () => {
  it.each([
    ['https://octobot.example/card/01084', { kind: 'card', id: '01084' }],
    ['/card/01001a', { kind: 'card', id: '01001A' }],
    [`/cards/si/${SET}?kind=Ally&in=Justice&in=Basic`, { kind: 'collection', filter: 'si', type: SET, query: { kind: 'Ally', in: ['Justice', 'Basic'] } }],
    ['/cards/type/main%20scheme', { kind: 'collection', filter: 'type', type: 'main scheme', query: {} }],
    ['/search?query=web%20swing&sort=cost', { kind: 'search', text: 'web swing', query: { query: 'web swing', sort: 'cost' } }],
    ['/deckbuilder', { kind: 'deck' }],
    ['/deckbuilder?hero=jubilee&cards=01088x2', { kind: 'deck', deck: { ...EMPTY_DECK, heroId: 'jubilee', cards: { '01088': 2 } } }],
  ])('reads %s', (text, expected) => expect(parseImportLink(text)).toEqual(expected));

  it.each(['/cards/si/not-a-uuid', '/cards/zz/Justice', '/card/..%2Fx', '/', 'https://example.com/anything', '/card/%E0%A4%A', '/deckbuilder?hero=nobody'])(
    'does not recognize %s', text => expect(parseImportLink(text)).toBe('unknown'));

  it.each(['3x Drop Kick', 'Nick Fury', '3x Drop Kick\n1x Nick Fury', ''])('leaves the decklist %j alone', text =>
    expect(parseImportLink(text)).toBeNull());
});

describe('cardsFromPage', () => {
  it('joins two sides into one card, even when a filter shows only one', () => {
    const cards = [
      makeCard({ Id: '01001A', Name: 'Spider-Man', Type: 'Hero' }),
      makeCard({ Id: '01001B', Name: 'Peter Parker', Type: 'Alter-Ego' }),
      makeCard({ Id: '01002', Type: 'Ally' }),
    ];
    const result = cardsFromPage(cards, { filter: 'type', query: { kind: 'Alter-Ego' } });
    expect(result).toHaveLength(1);
    expect(result[0].face.front.name).toBe('Spider-Man');
    expect(result[0].face.back?.name).toBe('Peter Parker');
  });

  it('gives a hero the same two sides from its page as from a deck, whichever side Cerebro lists first', () => {
    const cards = [
      makeCard({ Id: '35001A', Name: 'Logan', Type: 'Alter-Ego' }),
      makeCard({ Id: '35001B', Name: 'Wolverine', Type: 'Hero' }),
    ];
    const [fromPage] = cardsFromPage(cards, { filter: 'card' });
    const [fromDeck] = cardsFromDecklist([{ card: catalogCard('35001A')!, copies: 1 }]);
    expect(fromPage.code).toBe(fromDeck.code);
    expect(fromPage.face).toEqual(fromDeck.face);
  });

  it('keeps lettered cards apart when they are different cards', () => {
    expect(cardsFromPage([makeCard({ Id: '01043A' }), makeCard({ Id: '01043B' })], { filter: 'type' })).toHaveLength(2);
  });

  it('uses the printed count and art of the set being shown', () => {
    const card = makeCard({ Id: '01098', Printings: [printing('09999', 'other'), printing('01099')] });
    const [result] = cardsFromPage([card], { filter: 'si', type: SET });
    expect(result.copies).toBe(2);
    expect(result.face.front.image).toBe('/api/card-images/v1/official/01099.jpg');
    expect(cardsFromPage([card], { filter: 'type' })[0].copies).toBe(1);
  });

  it('applies the same filters as the page', () => {
    const cards = [makeCard({ Id: '1', Classification: 'Justice' }), makeCard({ Id: '2', Classification: 'Basic' }), makeCard({ Id: '3', Classification: 'Aggression' })];
    expect(cardsFromPage(cards, { filter: 'type', query: { in: ['Justice', 'Basic'] } }).map(card => card.code)).toEqual(['official:1', 'official:2']);
  });

  it('uses the counts and back image a community source supplies', () => {
    const card = makeCard({ Id: 'mine', Official: false, ImageUrl: 'https://mc4db.merlindumesnil.net/a.webp', BackImageUrl: 'https://mc4db.merlindumesnil.net/b.webp' });
    const [result] = cardsFromPage([card], { filter: 'ms', type: 'pack', copies: { mine: 3 } });
    expect(result).toMatchObject({ code: 'merlin:mine', copies: 3, face: { back: { image: 'https://mc4db.merlindumesnil.net/b.webp' } } });
  });
});

describe('pilesFromEncounter', () => {
  const encounter = (Id: string, Type: string, ...printings: Array<ReturnType<typeof printing>>) =>
    makeCard({ Id, Type, Classification: 'Encounter', Printings: printings });
  const cards = [
    encounter('01094', 'Villain', printing('01094', 'rhino')),
    encounter('01097A', 'Main Scheme', printing('01097A', 'rhino')), encounter('01097B', 'Main Scheme', printing('01097B', 'rhino')),
    encounter('01186', 'Treachery', printing('01186', 'standard')),
    // Printed in a chosen set and in one nobody chose.
    encounter('01110', 'Minion', printing('01111', 'other'), printing('01110', 'bombs')),
    encounter('99001', 'Environment', printing('99001', 'gauntlet')), encounter('99002', 'Environment', printing('99002', 'gauntlet')),
  ];

  it('deals one encounter deck with printed copies, and keeps required sets in their own piles', () => {
    const { piles } = pilesFromEncounter(cards, { sets: ['rhino', 'standard', 'bombs'], aside: ['gauntlet'] })!;
    expect(piles.map(pile => [pile.cards.map(card => card.code.split(':')[1]).join(), pile.deck ?? false])).toEqual([
      ['01094', false], ['01097A', false], ['01186,01186,01110,01110', true], ['99001,99002', false],
    ]);
  });

  it('keeps the villains and main schemes of each set in their own piles, with one deck', () => {
    const underling = [
      encounter('60065', 'Villain', printing('60065', 'bullseye')), encounter('60066', 'Villain', printing('60066', 'bullseye')),
      encounter('60069', 'Minion', printing('60069', 'bullseye')),
    ];
    const { piles } = pilesFromEncounter([...cards, ...underling], { sets: ['bullseye', 'rhino'], aside: [] })!;
    expect(piles.map(pile => [pile.cards.map(card => card.code.split(':')[1]).join(), pile.deck ?? false])).toEqual([
      ['60065,60066', false], ['01094', false], ['01097A', false], ['60069', true],
    ]);
  });

  it('sets aside the Setup cards of a required set', () => {
    const gauntlet = makeCard({ Id: '21129', Type: 'Attachment', Classification: 'Encounter', Rules: 'Permanent. Setup.', Printings: [printing('21129', 'gauntlet')] });
    const { piles } = pilesFromEncounter([...cards, gauntlet], { sets: ['rhino'], aside: ['gauntlet'] })!;
    expect(piles.slice(2).map(pile => pile.cards.map(card => card.code))).toEqual([['official:21129'], ['official:99001', 'official:99002']]);
  });

  it('deals nothing when a set has no cards', () => {
    expect(pilesFromEncounter(cards, { sets: ['rhino', 'missing'], aside: [] })).toBeNull();
    expect(pilesFromEncounter(cards, { sets: ['rhino'], aside: ['missing'] })).toBeNull();
  });
});

describe('buildPiles', () => {
  it('sets identities, villains and main schemes beside the encounter deck', () => {
    const encounter = (Id: string, Type: string) => makeCard({ Id, Type, Classification: 'Encounter' });
    const { piles } = buildPiles(cardsFromPage([
      encounter('1', 'Villain'), encounter('2', 'Villain'), encounter('3A', 'Main Scheme'), encounter('3B', 'Main Scheme'),
      encounter('4', 'Minion'), encounter('5', 'Treachery'),
    ], { filter: 'type' }));
    expect(piles.map(pile => [pile.cards.map(card => card.code.split(':')[1]).join(), pile.cards[0].faceUp, pile.deck ?? false])).toEqual([
      ['1,2', true, false], ['3A', true, false], ['4,5', false, true],
    ]);
  });

  const encounterCard = (Id: string, Rules: string, Type = 'Environment') => makeCard({ Id, Rules, Type, Classification: 'Encounter' });
  const layout = (cards: Parameters<typeof cardsFromPage>[0]) => buildPiles(cardsFromPage(cards, { filter: 'type' })).piles
    .map(pile => [pile.cards.map(card => card.code.split(':')[1]).join(), pile.cards.every(card => card.faceUp), pile.deck ?? false]);

  it('sets each Setup, Permanent and two-sided card beside the encounter deck', () => {
    expect(layout([
      encounterCard('45075A', 'Permanent. Setup.\nForced Response: Flip this card over.'), encounterCard('45075B', 'Permanent.'),
      // Two-sided without either keyword.
      encounterCard('65003A', 'Flip this card.'), encounterCard('65003B', 'Flip this card.'),
      encounterCard('45127', 'Setup.\nThe villain gains retaliate 1.'),
      encounterCard('21101', 'Attach to the villain. <b>Permanent</b>.', 'Attachment'),
      // An instruction and a passing mention are not the keyword.
      encounterCard('90001', 'Setup: Put this into play.'), encounterCard('90002', 'Discard a card without permanent.'),
    ])).toEqual([
      ['21101', true, false], ['45075A', true, false], ['45127', true, false], ['65003A', true, false], ['90001,90002', false, true],
    ]);
  });

  it('puts more set-aside cards than one game has in a single pile', () => {
    const cards = Array.from({ length: 9 }, (_, index) => encounterCard(`9000${index}`, 'Setup.'));
    expect(layout(cards.slice(0, 8))).toHaveLength(8);
    expect(layout(cards)).toEqual([[cards.map(({ Id }) => Id).join(), true, false]]);
  });

  it('shows a single imported card face up', () => {
    expect(buildPiles(cardsFromPage([makeCard({ Id: '1' })], { filter: 'card' })).piles).toEqual([
      { side: 'player', cards: [{ code: 'official:1', faceUp: true }] },
    ]);
  });
});

describe('pilesFromDeck', () => {
  it('brings the identity, kit, chosen cards, obligation and nemesis set', () => {
    const payload = pilesFromDeck({ ...EMPTY_DECK, heroId: 'spider_man', aspects: ['Justice'], cards: { '01084': 1 } });
    const [identity, deck, ...others] = payload.piles;
    expect(identity.cards).toEqual([{ code: 'official:01001A', faceUp: false }]);
    expect(payload.faces['official:01001A'].back).toMatchObject({ name: 'Peter Parker', type: 'Alter-Ego' });
    expect(deck).toMatchObject({ deck: true, side: 'player' });
    expect(deck.cards).toHaveLength(16);
    expect(others.map(pile => [pile.side, pile.deck])).toEqual([['encounter', undefined], ['encounter', undefined]]);
    expect(cardCount(payload)).toBeGreaterThan(20);
  });

  it('keeps a chosen Setup card out of the draw deck', () => {
    const { piles } = pilesFromDeck({ ...EMPTY_DECK, heroId: 'spider_man', aspects: ['Leadership'], cards: { 58031: 1 } });
    expect(piles.find(pile => pile.cards.some(card => card.code === 'official:58031'))).toEqual(
      { side: 'player', cards: [{ code: 'official:58031', faceUp: true }] });
  });

  it('adds a hero\'s separate deck as its own pile', () => {
    const { piles } = pilesFromDeck({ ...EMPTY_DECK, heroId: 'doctor_strange' });
    expect(piles.filter(pile => pile.side === 'player').map(pile => pile.cards.length)).toEqual([1, 15, 5]);
  });
});

describe('cards that open like a book', () => {
  const sides = (number: string, Type: string) => ['A', 'B', 'C'].map(side => makeCard({ Id: `${number}${side}`, Name: side, Type }));

  it.each([
    ['ant', 'official:12001A', 'Ant-Man', 183, 254],
    ['wsp', 'official:13001A', 'Wasp', 183, 254],
    ['angel', 'official:42001A', 'Archangel', 254, 183],
  ])('brings the hero %s as one card with three sides', (heroId, code, name, width, height) => {
    const { faces, piles } = pilesFromDeck({ ...EMPTY_DECK, heroId });
    expect(piles[0].cards).toEqual([{ code, faceUp: false }]);
    expect(piles[1].deck).toBe(true);
    expect(faces[code]).toMatchObject({
      front: { type: 'Hero' }, back: { type: 'Alter-Ego' },
      open: { name, type: 'Hero', image: `/api/card-images/v1/${code.replace('official:', 'official/').replace(/A$/, 'C')}.jpg`, size: { width, height } },
    });
  });

  it('gives no other hero a third side', () => {
    const opening = HEROES.filter(({ id }) => Object.values(pilesFromDeck({ ...EMPTY_DECK, heroId: id }).faces).some(face => face.open));
    expect(opening.map(({ id }) => id).sort()).toEqual(['angel', 'ant', 'wsp']);
  });

  it('joins the three sides a page lists, and keeps other lettered cards apart', () => {
    const [apocalypse, ...none] = cardsFromPage(sides('45184', 'Villain'), { filter: 'type' });
    expect(none).toEqual([]);
    expect(apocalypse.face).toMatchObject({ front: { name: 'A' }, back: { name: 'B' }, open: { name: 'C', size: { width: 183, height: 252 } } });
    expect(cardsFromPage(sides('47007', 'Event'), { filter: 'type' })).toHaveLength(3);
    expect(cardsFromPage(sides('42001', 'Hero').slice(2), { filter: 'type' })).toHaveLength(1);
  });

  it('starts SP//dr as Peni Parker, with the suit on its inactive side', () => {
    const { faces, piles } = pilesFromDeck({ ...EMPTY_DECK, heroId: 'spdr' });
    const showing = piles.slice(0, 2).map(({ cards: [card] }) => (card.faceUp ? faces[card.code].front : faces[card.code].back));
    expect(showing).toMatchObject([{ type: 'Support' }, { name: 'Peni Parker', type: 'Alter-Ego' }]);
  });
});
