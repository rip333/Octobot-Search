import raw from '@/data/card-catalog.json';
import { IDENTITY_TYPES } from './cardVocabulary';
import { normalizeSearchText } from './searchText';

/**
 * Official player cards and hero kits, joined from MarvelCDB and Cerebro by
 * `scripts/build-card-catalog.mjs`. Large: import it only from the deckbuilder
 * and play area, never from a shared component.
 */
export interface CatalogCard {
  id: string;
  name: string;
  subname: string;
  type: string;
  aspect: string;
  cost: number | null;
  /** One letter per printed icon: p, m, e, w. */
  resources: string;
  traits: string[];
  set: string | null;
  /** The hero whose separate extra deck holds this card. */
  extraDeckFor: string | null;
  /** Copies printed in its own product. */
  copies: number;
  /** Most copies a deck may hold; `null` means it never goes in a deck. */
  limit: number | null;
  unique: boolean;
  permanent: boolean;
  /** Has the Setup keyword, so it starts in play even though a deck lists it. */
  setup: boolean;
  /** The original card this one reprints. */
  reprintOf: string | null;
  /** Cerebro image IDs. */
  image: string;
  back: string | null;
  backName: string | null;
  /** The back's card type, when it differs from the front's. */
  backType: string | null;
}

type RawCard = Partial<CatalogCard> & Pick<CatalogCard, 'id' | 'name' | 'type' | 'aspect'>;

const CARDS: readonly CatalogCard[] = (raw.cards as RawCard[]).map(card => ({
  subname: '', cost: null, resources: '', traits: [], set: null, extraDeckFor: null, copies: 1, limit: null,
  unique: false, permanent: false, setup: false, reprintOf: null, image: card.id, back: null, backName: null, backType: null,
  ...card,
}));

const BY_ID = new Map(CARDS.map(card => [card.id, card]));
const COPIES = new Map(Object.entries(raw.copies as Record<string, number>));
const SEPARATE_SIDES = new Set<string>(raw.separateSides);

/** The side a card shows once it is opened like a book, with its image's size in pixels. */
export interface FoldOut { id: string; name: string; width: number; height: number }

const FOLD_OUTS = new Map(Object.entries(raw.foldOuts as Record<string, Omit<FoldOut, 'id'>>));

/** The third side of the card with this number, as Ant-Man's giant form is, or `null` for an ordinary card. */
export const foldOutOf = (number: string): FoldOut | null => {
  const side = FOLD_OUTS.get(number);
  return side ? { id: `${number}C`, ...side } : null;
};

/** The newest product in the catalog, shown so a missing new card is explicable. */
export const NEWEST_PACK: string = raw.newestPack;

export const ASPECTS = ['Aggression', 'Justice', 'Leadership', 'Protection', "'Pool"] as const;
export const BASIC = 'Basic';

/** Finds a card by ID, resolving a reprint to its original. */
export const catalogCard = (id: string): CatalogCard | null => {
  const card = BY_ID.get(id.toUpperCase());
  return (card?.reprintOf ? BY_ID.get(card.reprintOf) : card) ?? null;
};

/** Copies of one printing in its own pack or set. Unlisted official cards have one. */
export const copiesOfPrinting = (printingId: string): number => COPIES.get(printingId.toUpperCase()) ?? 1;

/** Whether `<number>A` and `<number>B` are two sides of one card rather than two cards. */
export const sidesAreOneCard = (number: string): boolean => !SEPARATE_SIDES.has(number);

/** Whether a card starts beside the deck: it is Permanent or has the Setup keyword. */
export const startsAside = (id: string): boolean => {
  const card = catalogCard(id);
  return card !== null && (card.permanent || card.setup);
};

const deckAspects = new Set<string>([...ASPECTS, BASIC]);

/** Every distinct card a player may choose for a deck. */
export const DECK_POOL: readonly CatalogCard[] = CARDS.filter(card =>
  deckAspects.has(card.aspect) && card.limit !== null && card.set === null && card.reprintOf === null);

export interface Hero {
  /** The hero's set code; stable and unique even when two heroes share a name. */
  id: string;
  label: string;
  /** Identity cards and permanents: in play from the start, never in the deck. */
  setAside: CatalogCard[];
  /** The fixed cards every deck for this hero includes. */
  kit: CatalogCard[];
  /** Obligation; goes into the encounter deck. */
  obligations: CatalogCard[];
  nemesis: CatalogCard[];
  /** Cards the hero keeps in a separate deck. */
  extraDeck: CatalogCard[];
}

export const HEROES: readonly Hero[] = Array.from(
  new Set(CARDS.filter(card => card.type === 'Hero').map(card => card.set as string)),
).map(id => {
  const cards = CARDS.filter(card => card.set === id);
  const identity = cards.find(card => card.type === 'Hero') as CatalogCard;
  const alterEgo = identity.backName ?? cards.find(card => card.type === 'Alter-Ego')?.name;

  return {
    id,
    label: alterEgo && alterEgo !== identity.name ? `${identity.name} (${alterEgo})` : identity.name,
    setAside: cards.filter(card => IDENTITY_TYPES.has(card.type) || card.permanent),
    kit: cards.filter(card => !IDENTITY_TYPES.has(card.type) && !card.permanent && card.aspect !== 'Encounter'),
    obligations: cards.filter(card => card.aspect === 'Encounter'),
    nemesis: CARDS.filter(card => card.set === `${id}_nemesis`),
    extraDeck: CARDS.filter(card => card.extraDeckFor === id),
  };
}).sort((a, b) => a.label.localeCompare(b.label));

export const heroById = (id: string): Hero | null => HEROES.find(hero => hero.id === id) ?? null;

/** Each card's name as decklist lookups compare it, worked out once: a decklist looks up every line. */
const NAME_KEYS = new Map(CARDS.map(card => [card, normalizeSearchText(card.name)]));
const nameKey = (card: CatalogCard): string => NAME_KEYS.get(card) ?? normalizeSearchText(card.name);

const BY_NAME = new Map<string, CatalogCard[]>();
for (const card of CARDS) {
  if (card.reprintOf) continue;
  const key = nameKey(card);
  BY_NAME.set(key, [...(BY_NAME.get(key) ?? []), card]);
}

/** Every distinct catalog card with this name, ignoring case and punctuation. */
export const catalogCardsNamed = (name: string): CatalogCard[] => BY_NAME.get(normalizeSearchText(name)) ?? [];

/** Product names to the first two digits of their card codes. */
const PACKS = new Map(Object.entries(raw.packs as Record<string, string[]>).map(([name, codes]) => [normalizeSearchText(name), codes]));

const PACK_NAMES_BY_CODE = new Map<string, string[]>();
for (const [name, codes] of Object.entries(raw.packs as Record<string, string[]>)) {
  for (const code of codes) PACK_NAMES_BY_CODE.set(code, [...(PACK_NAMES_BY_CODE.get(code) ?? []), name]);
}

/**
 * The product a card number was printed in, from MarvelCDB's pack list: a
 * pack label, not a set. `null` when its first two digits name no product or
 * more than one.
 */
export const packLabelOf = (id: string): string | null => {
  const names = PACK_NAMES_BY_CODE.get(id.slice(0, 2)) ?? [];
  return names.length === 1 ? names[0] : null;
};

/** The hero a `Name (Pack)` line means, or `null`. */
export const heroInPack = (name: string, pack: string): Hero | null => {
  const codes = PACKS.get(normalizeSearchText(pack)) ?? [];
  const key = normalizeSearchText(name);
  return HEROES.find(hero => hero.setAside.some(card => card.type === 'Hero'
    && nameKey(card) === key && codes.includes(card.id.slice(0, 2)))) ?? null;
};

/**
 * The deck cards with this name printed in this pack, as originals; a reprint
 * counts for the pack it is in. Identities are left out, because a list never
 * counts them. `null` when no pack has that name.
 */
export const catalogCardsInPack = (name: string, pack: string): CatalogCard[] | null => {
  const codes = PACKS.get(normalizeSearchText(pack));
  if (!codes) return null;
  const key = normalizeSearchText(name);
  const found = CARDS.filter(card => nameKey(card) === key && codes.includes(card.id.slice(0, 2))
    && !IDENTITY_TYPES.has(card.type) && card.aspect !== 'Encounter');
  // Punctuation is all that separates two of Groot's cards.
  const exact = found.filter(card => card.name === name);
  return Array.from(new Set((exact.length > 0 ? exact : found).flatMap(card => catalogCard(card.id) ?? [])));
};
