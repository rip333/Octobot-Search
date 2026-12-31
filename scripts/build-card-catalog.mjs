/**
 * Rebuilds src/data/card-catalog.json src/data/card-text.json and
 * src/data/marvelcdb-import.json, and adds missing public/hero-portraits; delete
 * a portrait to redraw it. Run after a new product release:
 *
 *   node scripts/build-card-catalog.mjs
 *
 * MarvelCDB supplies copies per pack and deck limits, which Cerebro does not
 * have. Cerebro decides which image IDs exist. The output has no timestamp, so
 * the same source data always produces the same bytes.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const OUTPUT = new URL('../src/data/card-catalog.json', import.meta.url);
const TEXT_OUTPUT = new URL('../src/data/card-text.json', import.meta.url);
const IMPORT_OUTPUT = new URL('../src/data/marvelcdb-import.json', import.meta.url);
const PORTRAITS = new URL('../public/hero-portraits/', import.meta.url);
const CACHED_IMAGES = 'https://octobot-search.vercel.app/api/card-images/v1/official/';
const MARVELCDB = 'https://marvelcdb.com/api/public/cards/?encounter=1';
const IMAGES = 'https://pub-d27e6715f4ba4529bc9d8fd13938a5a1.r2.dev/cerebro-cards/official/';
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
const cerebroTypes = new Map(cerebro.map(card => [card.Id.toUpperCase(), card.Type]));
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
    return { image: idOf(sibling), name: sibling.name, type: sibling.type_name };
  }
  if (!match && card.double_sided && imageIds.has(`${idOf(card)}B`)) {
    return { image: `${idOf(card)}B`, name: card.back_name ?? card.name, type: card.type_name };
  }
  return null;
};

/**
 * A card has two sides, so a C side beside a linked A and B is that card opened
 * like a book, as Ant-Man's giant form is. Every other lettered group is
 * several cards.
 */
const isFoldOut = card => /^\d+c$/.test(card.code)
  && byCode.has(card.code.replace(/c$/, 'a')) && reverseOf(byCode.get(card.code.replace(/c$/, 'a'))) !== null;

/** The size an image shows at, as some files are stored turned. */
const sizeOf = async id => {
  const response = await fetch(`${IMAGES}${id}.jpg`);
  if (!response.ok) throw new Error(`The image of ${id} answered ${response.status}`);
  const { autoOrient: { width, height } } = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  // An ordinary card is about 710 by 1030; one opened out has that as its short edge.
  if (Math.min(width, height) < 900) throw new Error(`${id} is ${width} by ${height}, too small for a card opened out`);
  return { width, height };
};

/** Opened sides by card number. Only the image tells which way a card opens. */
const foldOuts = {};
for (const card of source.filter(isFoldOut).sort((a, b) => (a.code < b.code ? -1 : 1))) {
  foldOuts[card.code.slice(0, -1)] = { name: card.name, ...await sizeOf(idOf(card)) };
}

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
  .filter(card => (DECK_ASPECTS.has(card.faction_code) || belongsToHero(card)) && !isReverse(card) && !isFoldOut(card))
  .map(card => {
    const id = idOf(card);
    const reverse = reverseOf(card);
    let [image, back] = [frontImage(id), reverse?.image];
    if (reverse && reverse.type !== card.type_name
      && cerebroTypes.get(image) === reverse.type && cerebroTypes.get(back) === card.type_name) [image, back] = [back, image];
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
      // The keyword stands alone; "Setup: Put..." is an instruction.
      setup: /(^|\n|\. ?)Setup\./.test((card.text ?? '').replace(/<[^>]*>/g, '')),
      reprintOf: card.duplicate_of_code?.toUpperCase(),
      image: image === id ? undefined : image,
      back,
      backName: reverse && reverse.name !== card.name ? reverse.name : undefined,
      backType: reverse && reverse.type !== card.type_name ? reverse.type : undefined,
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

/** Which code prefixes each product uses, so a card named with its pack can be told from its namesakes. */
const prefixes = new Map();
for (const card of source) {
  prefixes.set(card.pack_name, new Set([...(prefixes.get(card.pack_name) ?? []), card.code.slice(0, 2)]));
}
const packs = Object.fromEntries([...prefixes]
  .map(([name, codes]) => [name, [...codes].sort()])
  .sort(([a], [b]) => (a < b ? -1 : 1)));

// One card per line keeps release diffs reviewable.
const json = `{"newestPack":${JSON.stringify(newest.pack_name)},
"packs":${JSON.stringify(packs)},
"copies":${JSON.stringify(copies)},
"separateSides":${JSON.stringify(separateSides)},
"foldOuts":${JSON.stringify(foldOuts)},
"cards":[
${cards.map(card => JSON.stringify(card)).join(',\n')}
]}
`;
await writeFile(OUTPUT, json);

/** Rules text for cards a deck can hold, kept apart because only the deckbuilder's search reads it. */
const plainText = text => text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const texts = cards
  .filter(card => card.limit !== undefined && card.set === undefined && card.reprintOf === undefined && byCode.get(card.id.toLowerCase())?.text)
  .map(card => `${JSON.stringify(card.id)}:${JSON.stringify(plainText(byCode.get(card.id.toLowerCase()).text))}`);
await writeFile(TEXT_OUTPUT, `{\n${texts.join(',\n')}\n}\n`);

/**
 * What the deckbuilder needs to write text MarvelCDB's own import reads. That
 * import takes the first non-hero card with the given name and pack, so a later
 * card sharing both can never be reached.
 */
const packByPrefix = {};
const unreachable = [];
for (const { id, type } of cards) {
  const card = byCode.get(id) ?? byCode.get(id.toLowerCase());
  const prefix = id.slice(0, 2);
  packByPrefix[prefix] ??= card.pack_name;
  if (packByPrefix[prefix] !== card.pack_name) throw new Error(`${id} is not from ${packByPrefix[prefix]}`);
  const first = source.find(other => other.type_code !== 'hero' && other.name === card.name && other.pack_name === card.pack_name);
  if (type !== 'Hero' && first !== card) unreachable.push(id);
}
await writeFile(IMPORT_OUTPUT, `${JSON.stringify({ packByPrefix, unreachable }, null, 1)}\n`);
await mkdir(PORTRAITS, { recursive: true });
for (const set of new Set(cards.filter(card => card.type === 'Hero').map(card => card.set))) {
  const file = new URL(`${set}.webp`, PORTRAITS);
  if (existsSync(file)) continue;
  const hero = cards.find(card => card.type === 'Hero' && card.set === set);
  const response = await fetch(`${CACHED_IMAGES}${hero.image ?? hero.id}.jpg`);
  if (!response.ok) throw new Error(`The image of ${hero.name} answered ${response.status}`);
  const { data, info } = await sharp(Buffer.from(await response.arrayBuffer())).autoOrient().toBuffer({ resolveWithObject: true });
  const side = Math.round(info.height / 2);
  if (side > info.width) throw new Error(`The image of ${hero.name} is ${info.width} by ${info.height}, too narrow for a portrait`);
  await writeFile(file, await sharp(data)
    .extract({ left: Math.round((info.width - side) / 2), top: 0, width: side, height: side })
    .resize(128, 128).webp({ quality: 80 }).toBuffer());
}
console.log(`${cards.length} cards, ${Object.keys(copies).length} multi-copy entries, through ${newest.pack_name}.`);
