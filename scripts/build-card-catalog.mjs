/**
 * Rebuilds src/data/card-catalog.json. Run after a new product release:
 *
 *   node scripts/build-card-catalog.mjs
 *
 * MarvelCDB supplies copies per pack and deck limits, which Cerebro does not
 * have. Cerebro decides which image IDs exist. The output has no timestamp, so
 * the same source data always produces the same bytes.
 */
import { writeFile } from 'node:fs/promises';

const OUTPUT = new URL('../src/data/card-catalog.json', import.meta.url);
const MARVELCDB = 'https://marvelcdb.com/api/public/cards/?encounter=1';
const CEREBRO = `https://cerebro-beta-bot.herokuapp.com/query?${new URLSearchParams({ input: '(o:"true")' })}`;

/**
 * MarvelCDB codes with no Cerebro card under the same code, reviewed by hand.
 * Anything else unmatched stops the script.
 */
const KNOWN_UNMATCHED = new Set([
  '10098', // Shang-Chi promo; Cerebro has no entry.
  '90001', '90002', '90003', '90004', '90005', // Ronan promo; Cerebro files it as 00001-00005.
]);

const ASPECTS = {
  aggression: 'Aggression', justice: 'Justice', leadership: 'Leadership', protection: 'Protection',
  pool: "'Pool", basic: 'Basic', hero: 'Hero', encounter: 'Encounter',
};

const getJson = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data) || data.length < 1000) throw new Error(`${new URL(url).host} returned an incomplete list`);
  return data;
};

const [source, cerebro] = await Promise.all([getJson(MARVELCDB), getJson(CEREBRO)]);

const imageIds = new Set();
for (const card of cerebro) {
  imageIds.add(card.Id.toUpperCase());
  for (const printing of card.Printings) imageIds.add(printing.ArtificialId.toUpperCase());
}

const idOf = card => card.code.toUpperCase();
const byCode = new Map(source.map(card => [card.code, card]));

/** Cerebro sometimes adds a side letter MarvelCDB leaves out. */
const frontImage = code => [code, `${code}A`].find(id => imageIds.has(id));

const unexplained = source.filter(card => !frontImage(idOf(card)) && !KNOWN_UNMATCHED.has(card.code));
if (unexplained.length > 0) {
  throw new Error(`No Cerebro match: ${unexplained.map(card => `${card.code} ${card.name}`).join(', ')}`);
}

/** The reverse of a two-sided card: a linked MarvelCDB record, or a Cerebro-only B side. */
const reverseOf = card => {
  const match = card.code.match(/^(\d+)a$/);
  const sibling = match && byCode.get(`${match[1]}b`);
  if (sibling && (sibling.linked_to_code === card.code || card.linked_to_code === sibling.code)) {
    return { image: idOf(sibling), name: sibling.name };
  }
  if (!match && card.double_sided && imageIds.has(`${idOf(card)}B`)) {
    return { image: `${idOf(card)}B`, name: card.back_name ?? card.name };
  }
  return null;
};

const heroSets = new Set(source.filter(card => card.type_code === 'hero').map(card => card.card_set_code));
const belongsToHero = card => {
  const set = card.card_set_code;
  return heroSets.has(set) || heroSets.has(card.card_set_parent_code) || heroSets.has(set?.replace(/_nemesis$/, ''));
};
const DECK_ASPECTS = new Set(['aggression', 'justice', 'leadership', 'protection', 'pool', 'basic']);
const isReverse = card => /b$/.test(card.code)
  && byCode.has(card.code.replace(/b$/, 'a'))
  && reverseOf(byCode.get(card.code.replace(/b$/, 'a'))) !== null;

const resourcesOf = card => [['p', 'physical'], ['m', 'mental'], ['e', 'energy'], ['w', 'wild']]
  .map(([icon, name]) => icon.repeat(card[`resource_${name}`] ?? 0)).join('');

/** `S.H.I.E.L.D. Spy.` is two traits; an initialism keeps its closing dot. */
const traitsOf = card => (card.traits ?? '')
  .split(/\.\s+|\.$/)
  .map(trait => trait.trim())
  .filter(Boolean)
  .map(trait => (/^(\p{L}\.)+\p{L}$/u.test(trait) ? `${trait}.` : trait));

/** Drops empty values so the file carries only what differs from the defaults in cardCatalog.ts. */
const compact = record => Object.fromEntries(
  Object.entries(record).filter(([, value]) => value !== undefined && value !== null && value !== '' && value !== false
    && !(Array.isArray(value) && value.length === 0)),
);

const cards = source
  .filter(card => (DECK_ASPECTS.has(card.faction_code) || belongsToHero(card)) && !isReverse(card))
  .map(card => {
    const id = idOf(card);
    const image = frontImage(id);
    const reverse = reverseOf(card);
    return compact({
      id,
      name: card.name,
      subname: card.subname,
      type: card.type_name,
      aspect: ASPECTS[card.faction_code],
      cost: card.cost,
      resources: resourcesOf(card),
      traits: traitsOf(card),
      set: card.card_set_code,
      // A hero's extra deck, such as Doctor Strange's invocations.
      extraDeckFor: card.card_set_type_name_code === 'hero_special' ? card.card_set_parent_code : undefined,
      copies: card.quantity === 1 ? undefined : card.quantity,
      limit: card.deck_limit,
      unique: card.is_unique,
      permanent: card.permanent,
      reprintOf: card.duplicate_of_code?.toUpperCase(),
      image: image === id ? undefined : image,
      back: reverse?.image,
      backName: reverse && reverse.name !== card.name ? reverse.name : undefined,
    });
  })
  .sort((a, b) => (a.id < b.id ? -1 : 1));

/**
 * Copies for every official printing with more than one, under Cerebro's ID.
 * MarvelCDB also lists some sided cards under a bare number (`01144` beside
 * `01144a`); that total covers every side, so it is skipped.
 */
const counts = new Map();
for (const card of source) {
  if (!byCode.has(`${card.code}a`)) counts.set(frontImage(idOf(card)) ?? idOf(card), card.quantity);
}
// Cards too new for MarvelCDB: Cerebro numbers copies within a set, as in `12-13`.
for (const printing of cerebro.flatMap(card => card.Printings)) {
  const range = printing.SetNumber?.match(/^(\d+)-(\d+)$/);
  const id = printing.ArtificialId.toUpperCase();
  if (range && !counts.has(id)) counts.set(id, Number(range[2]) - Number(range[1]) + 1);
}
const copies = Object.fromEntries([...counts].filter(([, count]) => count > 1).sort(([a], [b]) => (a < b ? -1 : 1)));

/** `01043A` and `01043B` are different cards, not two sides of one; every other A/B pair is one card. */
const separateSides = source
  .filter(card => /^\d+a$/.test(card.code) && byCode.has(card.code.replace(/a$/, 'b')) && reverseOf(card) === null)
  .map(card => card.code.slice(0, -1))
  .sort();

const newest = source.filter(card => /^[0-8]/.test(card.code)).reduce((a, b) => (a.code > b.code ? a : b));

// One card per line keeps release diffs reviewable.
const json = `{"newestPack":${JSON.stringify(newest.pack_name)},
"copies":${JSON.stringify(copies)},
"separateSides":${JSON.stringify(separateSides)},
"cards":[
${cards.map(card => JSON.stringify(card)).join(',\n')}
]}
`;
await writeFile(OUTPUT, json);
console.log(`${cards.length} cards, ${Object.keys(copies).length} multi-copy entries, through ${newest.pack_name}.`);
