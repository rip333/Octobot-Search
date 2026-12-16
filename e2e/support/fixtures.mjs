/** Small invented Cerebro responses. Names are long and dense on purpose, to stress wrapping. */
const SET_TYPES = ['Hero Set', 'Villain Set', 'Modular Set'];
const uuid = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;

export const HERO_SET_ID = uuid(1);

export const sets = Array.from({ length: 24 }, (_, index) => ({
  Id: uuid(index + 1),
  Name: index % 5 === 0 ? `A Very Long Collection Name Number ${index + 1}` : `Set ${index + 1}`,
  Type: SET_TYPES[index % SET_TYPES.length],
  Official: true,
  // The first villain set requires one modular set and recommends another.
  ...(index === 1 ? { Modulars: 1, Requires: [uuid(3)], Recommends: [uuid(6)] } : {}),
}));

export const packs = Array.from({ length: 12 }, (_, index) => ({
  Id: uuid(index + 101),
  Name: index === 0 ? 'Core Set' : `Pack ${index + 1}`,
  Number: String(index + 1),
}));

const card = (Id, Name, overrides = {}) => ({
  Id, Name, Official: true, Deleted: false, Unique: false, Classification: 'Justice', Type: 'Event',
  Cost: '1', Subname: null, Rules: 'Draw 1 card.', Traits: ['Skill'], ImageUrl: '',
  Printings: [{ ArtificialId: Id, PackId: uuid(101), PackNumber: '1', SetId: HERO_SET_ID, SetNumber: '1', UniqueArt: true }],
  ...overrides,
});

const encounterCard = (Id, Name, Type, set) => card(Id, Name, {
  Type, Classification: 'Encounter', Cost: null,
  Printings: [{ ArtificialId: Id, PackId: uuid(101), PackNumber: '1', SetId: uuid(set), SetNumber: '1', UniqueArt: true }],
});

/** The cards of the first villain set, its required set, and its recommended set. */
const encounterCards = [
  encounterCard('91001', 'Test Villain', 'Villain', 2),
  encounterCard('91002', 'Test Minion', 'Minion', 2),
  encounterCard('91003', 'First Gem', 'Environment', 3),
  encounterCard('91004', 'Second Gem', 'Environment', 3),
  encounterCard('91005', 'Test Treachery', 'Treachery', 6),
];

export const cards = [
  card('90001', 'Tangled Strand', { Rules: `${'Choose a friendly character. '.repeat(6)}Place 1 web counter here.` }),
  card('90002', 'Web', { Type: 'Upgrade', Cost: '3' }),
  card('90003', 'Plain Ally', { Type: 'Ally', Cost: '2', Classification: 'Basic', Traits: ['Avenger'], Rules: 'web' }),
  card('90004', 'Sideways Plot', { Type: 'Side Scheme', Classification: 'Encounter', Cost: null, Rules: 'web' }),
];

/** Every query gets the same cards, except a name the tests reserve for "nothing found". */
export const respond = url => {
  const { pathname, searchParams } = new URL(url, 'http://fixture.test');
  if (pathname === '/sets') return sets;
  if (pathname === '/packs') return packs;
  if (pathname !== '/query') return null;
  const input = searchParams.get('input') ?? '';
  if (input.includes('nothingmatches')) return [];
  // Only an encounter asks for several sets at once.
  if (/si:.*\|.*si:/.test(input)) return encounterCards;
  const id = input.match(/id:"(\w+)"/)?.[1];
  return id ? cards.filter(entry => entry.Id === id) : cards;
};
