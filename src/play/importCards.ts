import type { MarvelCdbDeck, MarvelCdbDeckKind } from '@/api/marvelcdb';
import { BrowseFilter, isCerebroCardId, parseBrowseRoute } from '@/api/routeParams';
import { Deck, deckEntries } from '@/deck/deck';
import { readDeckLink } from '@/deck/deckLink';
import { Card } from '@/models/Card';
import { CatalogCard, HEROES, catalogCard, copiesOfPrinting, foldOutOf, heroById, sidesAreOneCard, startsAside } from '@/utils/cardCatalog';
import { cardImageSource, officialImageSource } from '@/utils/cardImage';
import { IDENTITY_TYPES, MAIN_SCHEME, VILLAIN_TYPES } from '@/utils/cardVocabulary';
import { CardSortKey, deriveCardFacets, filterAndSortCards } from '@/utils/cardFilters';
import { RouteQuery, filtersFromQuery } from '@/utils/filterQuery';
import { EncounterSets, readEncounter } from './encounterLink';
import { CARD_HEIGHT, CardFace, CardSide, ImportPayload, ImportPile } from './table';

/** Above this, the play area asks before adding. The largest official pack has 209 cards. */
export const CONFIRM_ABOVE = 250;

/* ---------- Recognizing a link ---------- */

export type ImportLink =
  | { kind: 'card'; id: string }
  | { kind: 'collection'; filter: BrowseFilter; type: string; query: RouteQuery }
  | { kind: 'search'; text: string; query: RouteQuery }
  /** The deck in the link, or the one the deckbuilder is holding. */
  | { kind: 'deck'; deck?: Deck }
  | ({ kind: 'encounter' } & EncounterSets)
  | { kind: 'marvelcdb'; list: MarvelCdbDeckKind; id: string };

const queryOf = (parameters: URLSearchParams): RouteQuery =>
  Object.fromEntries(Array.from(new Set(parameters.keys())).map(key => {
    const values = parameters.getAll(key);
    return [key, values.length > 1 ? values : values[0]];
  }));

/**
 * Reads a pasted page address. Only the path and query are used, matched against
 * Octobot's own routes, so a link can never make the app contact a site it names.
 * A MarvelCDB deck address gives only its number, for a fixed API address.
 * Returns `null` for text that is not a link, and `'unknown'` for other pages.
 */
export const parseImportLink = (text: string): ImportLink | 'unknown' | null => {
  const trimmed = text.trim();
  if (!/^(https?:\/\/|\/)\S*$/i.test(trimmed)) return null;

  try {
    const url = new URL(trimmed, 'https://octobot.invalid');
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const query = queryOf(url.searchParams);
    const [page] = parts;

    if (/^(www\.)?marvelcdb\.com$/.test(url.hostname)) {
      const [list, view, id] = parts;
      return (list === 'deck' || list === 'decklist') && view === 'view' && /^\d{1,10}$/.test(id ?? '')
        ? { kind: 'marvelcdb', list, id } : 'unknown';
    }

    if (page === 'deckbuilder' && parts.length === 1) {
      if (query.hero === undefined && query.cards === undefined) return { kind: 'deck' };
      // A shared deck this site cannot read must never turn into the player's own deck.
      const linked = readDeckLink(query);
      return linked ? { kind: 'deck', deck: linked.deck } : 'unknown';
    }
    if (page === 'encounter' && parts.length === 1) {
      const encounter = readEncounter(query);
      if (encounter) return { kind: 'encounter', ...encounter };
    }
    if (page === 'card' && parts.length === 2 && isCerebroCardId(parts[1])) return { kind: 'card', id: parts[1].toUpperCase() };
    if (page === 'search' && parts.length === 1 && typeof query.query === 'string') return { kind: 'search', text: query.query, query };
    if (page === 'cards' && parts.length === 3) {
      const route = parseBrowseRoute(parts[1], parts[2]);
      if (route) return { kind: 'collection', ...route, query };
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
};

/* ---------- Turning cards into piles ---------- */

type Placement = 'identity' | 'villain' | 'scheme' | 'aside' | 'deck';
export interface PlayCard { code: string; face: CardFace; copies: number; side: 'player' | 'encounter'; placement: Placement; /** Keeps the villains and main schemes of different sets in separate piles. */ set?: string }

/** The Setup or Permanent keyword, as its own sentence. "Setup: Put..." is an instruction, not the keyword. */
const hasAsideKeyword = (rules = ''): boolean => /(^|\n|\. ?)(Setup|Permanent)\./.test(rules.replace(/<[^>]*>/g, ''));

const placementOf = (type: string, aside: boolean): Placement => {
  if (IDENTITY_TYPES.has(type)) return 'identity';
  if (VILLAIN_TYPES.has(type)) return 'villain';
  if (type === MAIN_SCHEME) return 'scheme';
  return aside ? 'aside' : 'deck';
};

export const cardCount = (payload: ImportPayload): number =>
  payload.piles.reduce((sum, pile) => sum + pile.cards.length, 0);

/** More than this means a browse list, not one game, so they share one pile. No official set has more than six cards set aside. */
const MAX_LOOSE: Partial<Record<Placement, number>> = { identity: 4, aside: 8 };

/**
 * Sorts cards into piles. Identities, villains, main schemes, and Setup,
 * Permanent and two-sided cards are never shuffled in, so they are set beside
 * the deck; player and encounter cards are kept apart. Nothing else is arranged.
 */
export const buildPiles = (cards: PlayCard[]): ImportPayload => {
  const faces = Object.fromEntries(cards.map(card => [card.code, card.face]));
  const expand = (group: PlayCard[], faceUp: boolean) => group.flatMap(card =>
    Array.from({ length: card.copies }, () => ({
      code: card.code,
      // No game starts in hero form. SP//dr's suit has no alter-ego: its other side is a support.
      faceUp: faceUp && !(card.face.front.type === 'Hero' && card.face.back),
    })));
  const bySet = (group: PlayCard[]) => Array.from(new Set(group.map(({ set }) => set)), set => group.filter(card => card.set === set));

  if (cards.length === 1) return { faces, piles: [{ side: cards[0].side, cards: expand(cards, true) }] };

  const piles: ImportPile[] = [];
  for (const side of ['player', 'encounter'] as const) {
    const placed = (placement: Placement) => cards.filter(card => card.placement === placement && card.side === side);

    for (const placement of ['identity', 'villain', 'scheme', 'aside'] as const) {
      const ready = expand(placed(placement), true);
      const loose = ready.length <= (MAX_LOOSE[placement] ?? 0);
      piles.push(...(loose ? ready.map(card => ({ side, cards: [card] }))
        : placement === 'villain' || placement === 'scheme' ? bySet(placed(placement)).map(group => ({ side, cards: expand(group, true) }))
          : [{ side, cards: ready }]));
    }
    piles.push({ side, cards: expand(placed('deck'), false), deck: true });
  }
  return { faces, piles: piles.filter(pile => pile.cards.length > 0) };
};

interface Sided { front: Card; back: Card | null; open?: Card }

/** Whether a C side is the same card opened, rather than a card of its own. */
const isOpenedSide = (card: Card, number: string) => card.Official && foldOutOf(number) !== null;

/** Joins the A and B sides Cerebro lists separately, and the C side of a card that opens. */
const pairSides = (cards: Card[]): Sided[] => {
  const byId = new Map(cards.map(card => [card.Id.toUpperCase(), card]));
  return cards.flatMap(card => {
    const match = card.Id.toUpperCase().match(/^(.*\d)([ABC])$/);
    if (!match || (match[2] === 'C' && !isOpenedSide(card, match[1])) || (card.Official && !sidesAreOneCard(match[1]))) return [{ front: card, back: null }];
    // Without its other sides, as in a filtered list, an opened side still shows.
    if (match[2] === 'C') return byId.has(`${match[1]}A`) ? [] : [{ front: card, back: null }];
    if (match[2] === 'B') return byId.has(`${match[1]}A`) ? [] : [{ front: card, back: null }];
    const open = isOpenedSide(card, match[1]) ? byId.get(`${match[1]}C`) : undefined;
    return [{ front: card, back: byId.get(`${match[1]}B`) ?? null, ...(open ? { open } : {}) }];
  });
};

const sideOf = (card: Card, printingId?: string): CardSide =>
  ({ name: card.Name, type: card.Type, image: cardImageSource(card, printingId) });

/** An opened card beside an ordinary one, whose image is 1030 pixels tall. */
const openedSize = (number: string): CardSide['size'] => {
  const foldOut = foldOutOf(number);
  const units = (pixels: number) => Math.round((pixels * CARD_HEIGHT) / 1030);
  return foldOut ? { width: units(foldOut.width), height: units(foldOut.height) } : undefined;
};
const numberOf = (id: string) => id.replace(/[A-Z]$/i, '');

export interface PageSource {
  filter: BrowseFilter | 'search' | 'card';
  type?: string;
  query?: RouteQuery;
  searchText?: string;
  /** Counts a community source supplied, by card ID. */
  copies?: Record<string, number>;
}

/**
 * The cards a results page shows for these filters, as table cards. Sides are
 * joined before filtering, so filtering to heroes still brings the alter-ego.
 */
export const cardsFromPage = (cards: Card[], source: PageSource): PlayCard[] => {
  const defaultSort: CardSortKey = source.searchText ? 'relevance' : 'id';
  const filters = filtersFromQuery(source.query ?? {}, deriveCardFacets(cards), defaultSort);
  const order = new Map(filterAndSortCards(cards, filters, source.searchText).map((card, index) => [card.Id, index]));
  const rank = ({ front, back, open }: Sided) =>
    Math.min(...[front, back, open].map(side => (side && order.get(side.Id)) ?? Infinity));
  const prefix = (card: Card) => (source.filter === 'ms' ? 'merlin' : card.Official ? 'official' : 'community');

  return pairSides(cards)
    .filter(sided => rank(sided) < Infinity)
    .sort((a, b) => rank(a) - rank(b))
    .map(({ front, back, open }) => {
      // A set or pack page means the printing that belongs to it.
      const printing = front.Printings.find(candidate =>
        (source.filter === 'si' && candidate.SetId === source.type) || (source.filter === 'pi' && candidate.PackId === source.type));
      const printingId = printing?.ArtificialId;
      const backSide = back ? sideOf(back)
        : front.BackImageUrl ? { name: front.Name, type: front.Type, image: cardImageSource(front, undefined, true) }
          : undefined;
      const listed = sideOf(front, printingId);
      const [shown, reverse] = backSide?.type === 'Hero' && front.Type === 'Alter-Ego' ? [backSide, listed] : [listed, backSide];

      return {
        code: `${prefix(front)}:${printingId ?? front.Id}`,
        face: {
          front: shown,
          ...(reverse ? { back: reverse } : {}),
          ...(open ? { open: { ...sideOf(open), size: openedSize(numberOf(open.Id)) } } : {}),
        },
        copies: source.copies?.[front.Id] ?? (printingId ? copiesOfPrinting(printingId) : 1),
        side: front.Classification === 'Encounter' ? 'encounter' : 'player',
        placement: placementOf(front.Type, backSide !== undefined || hasAsideKeyword(front.Rules) || (front.Official && startsAside(front.Id))),
      };
    });
};

/** Adds groups that wait beside the table; none of them is a draw deck yet. */
const withGroupsAside = (main: ImportPayload, groups: PlayCard[][]): ImportPayload => {
  const others = groups.filter(cards => cards.length > 0).map(buildPiles);
  return {
    faces: Object.assign({}, main.faces, ...others.map(group => group.faces)),
    piles: [...main.piles, ...others.flatMap(group => group.piles.map(({ side, cards }) => ({ side, cards })))],
  };
};

/**
 * One encounter from the cards of all its sets, or `null` when a set has no
 * cards, as an incomplete encounter is worse than none. Sets are read one at a
 * time, so each brings its own printings and copy counts.
 */
export const pilesFromEncounter = (cards: Card[], { sets, aside }: EncounterSets): ImportPayload | null => {
  const cardsOfSet = (id: string) => cardsFromPage(
    cards.filter(card => card.Printings.some(({ SetId }) => SetId === id)), { filter: 'si', type: id });
  const [main, others] = [sets.map(set => cardsOfSet(set).map(card => ({ ...card, set }))), aside.map(cardsOfSet)];
  if ([...main, ...others].some(group => group.length === 0)) return null;
  return withGroupsAside(buildPiles(main.flat()), others);
};

/* ---------- Decks and decklists ---------- */

const fromCatalog = (card: CatalogCard, copies: number): PlayCard => {
  const open = card.back === null ? null : foldOutOf(numberOf(card.id));
  return {
    code: `official:${card.id}`,
    face: {
      front: { name: card.name, type: card.type, image: officialImageSource(card.image) },
      ...(card.back ? {
        back: {
          name: card.backName ?? card.name,
          type: card.backType ?? card.type,
          image: officialImageSource(card.back),
        },
      } : {}),
      ...(open ? {
        open: { name: open.name, type: card.type, image: officialImageSource(open.id), size: openedSize(numberOf(card.id)) },
      } : {}),
    },
    copies,
    side: card.aspect === 'Encounter' ? 'encounter' : 'player',
    placement: placementOf(card.type, card.back !== null || card.permanent || card.setup),
  };
};

export const cardsFromDecklist = (entries: Array<{ card: CatalogCard; copies: number }>): PlayCard[] =>
  entries.map(({ card, copies }) => fromCatalog(card, copies));

type Entry = { card: CatalogCard; copies: number };

/** A list that already holds the hero's own cards, with everything else that hero brings to a game. */
export const pilesForHero = (heroId: string | null, entries: Entry[]): ImportPayload => {
  const hero = heroId ? heroById(heroId) : null;
  const listed = new Set(entries.map(({ card }) => card.id));
  const own = (cards: CatalogCard[] = []) => cardsFromDecklist(
    cards.filter(({ id }) => !listed.has(id)).map(card => ({ card, copies: card.copies })));
  const main = buildPiles([...own(hero?.setAside), ...cardsFromDecklist(entries)]);
  return withGroupsAside(main, [hero?.extraDeck, hero?.obligations, hero?.nemesis].map(own));
};

/** A deckbuilder deck with everything its hero brings. */
export const pilesFromDeck = (deck: Deck): ImportPayload => {
  const kit = (deck.heroId && heroById(deck.heroId)?.kit) || [];
  return pilesForHero(deck.heroId, [...kit.map(card => ({ card, copies: card.copies })), ...deckEntries(deck)]);
};

/** The same card on two lines, or under two printings, is one entry with both counts. */
export const mergeEntries = (entries: Entry[]): Entry[] => {
  const merged = new Map<string, Entry>();
  for (const { card, copies } of entries) {
    merged.set(card.id, { card, copies: copies + (merged.get(card.id)?.copies ?? 0) });
  }
  return [...merged.values()];
};

/** A MarvelCDB deck, and how many of its cards the catalog does not know. */
export const pilesFromMarvelCdb = ({ heroCode, slots }: MarvelCdbDeck): { payload: ImportPayload; unknown: number } => {
  const set = catalogCard(heroCode)?.set;
  const hero = HEROES.find(({ id }) => id === set);
  const found = Object.entries(slots).filter(([, copies]) => copies > 0).map(([code, copies]) => ({ card: catalogCard(code), copies }));
  const known = found.filter((entry): entry is Entry => entry.card !== null);
  return {
    payload: pilesForHero(hero?.id ?? null, mergeEntries(known)),
    unknown: found.length - known.length + (hero ? 0 : 1),
  };
};
