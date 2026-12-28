import { fetchCerebroCards } from '@/api/cerebro';
import { OFFICIAL_ONLY, all, any, predicate, serializeCerebroQuery } from '@/api/cerebroQuery';
import { collectionQuery, setsQuery } from '@/api/collectionQuery';
import { requestJson } from '@/api/http';
import { fetchMarvelCdbDeck } from '@/api/marvelcdb';
import { isRecord } from '@/api/parse';
import { UpstreamResult, isUpstreamFailure } from '@/api/result';
import { loadActiveDeck } from '@/deck/library';
import { Card } from '@/models/Card';
import type { MerlinSetResponse } from '@/pages/api/browse/merlin/[pack]';
import { searchCards } from '@/searchCards';
import { checkSearchText } from '@/utils/searchText';
import { ImportLink, buildPiles, cardsFromPage, pilesFromDeck, pilesFromEncounter, pilesFromMarvelCdb } from './importCards';
import { ImportPayload } from './table';

/** A problem worth showing the player as written. */
export class ImportError extends Error {}

const cardsOrThrow = (result: UpstreamResult<Card[]>): Card[] => {
  if (isUpstreamFailure(result)) throw new ImportError('The card service is unavailable. Please try again.');
  if (result.status === 'empty') throw new ImportError('That page has no cards.');
  return result.data;
};

const loadMerlinSet = async (pack: string, signal: AbortSignal): Promise<MerlinSetResponse> => {
  const result = await requestJson({
    endpoint: 'octobot/merlin-set',
    url: `/api/browse/merlin/${encodeURIComponent(pack)}`,
    signal,
    emptyStatuses: [404],
  });
  if (result.status === 'success' && isRecord(result.data) && Array.isArray(result.data.cards) && isRecord(result.data.copies)) {
    return result.data as unknown as MerlinSetResponse;
  }
  throw new ImportError(result.status === 'empty'
    ? 'That community set was not found.'
    : 'That community set is unavailable. Please try again.');
};

const loadCard = async (id: string, signal: AbortSignal): Promise<ImportPayload> => {
  // Ask for every side so the card arrives whole.
  const number = id.replace(/[A-Z]$/, '');
  const ids = Array.from(new Set([id, number, `${number}A`, `${number}B`, `${number}C`]));
  const query = serializeCerebroQuery(all(any(...ids.map(value => predicate('id', value))), OFFICIAL_ONLY));
  const found = cardsOrThrow(await fetchCerebroCards(query, signal)).filter(card => ids.includes(card.Id.toUpperCase()));

  const cards = cardsFromPage(found, { filter: 'card' });
  const wanted = cards.find(card => card.code === `official:${id}`) ?? cards.find(card => card.face.back) ?? cards[0];
  if (!wanted) throw new ImportError('That card was not found.');
  return buildPiles([wanted]);
};

/** A MarvelCDB deck by its number. `note` tells the player about cards that could not come along. */
export const loadMarvelCdbDeck = async (
  { list, id }: Extract<ImportLink, { kind: 'marvelcdb' }>, signal: AbortSignal,
): Promise<{ payload: ImportPayload; note: string }> => {
  const result = await fetchMarvelCdbDeck(list, id, signal);
  // A browser cannot tell a private deck from a lost connection, so one message covers both.
  if (result.status !== 'success') {
    throw new ImportError('MarvelCDB did not send that deck. It may be private, or the site may be down. Paste its text export instead.');
  }
  const { payload, unknown } = pilesFromMarvelCdb(result.data);
  return { payload, note: unknown > 0 ? ` ${unknown} ${unknown === 1 ? 'card is' : 'cards are'} not in the catalog yet.` : '' };
};

/** Fetches the cards behind an Octobot link with the same calls its page makes. */
export const loadImport = async (link: Exclude<ImportLink, { kind: 'marvelcdb' }>, signal: AbortSignal): Promise<ImportPayload> => {
  switch (link.kind) {
    case 'deck': {
      const deck = link.deck ?? loadActiveDeck();
      if (!deck.heroId && Object.keys(deck.cards).length === 0) {
        throw new ImportError('The deckbuilder has no deck in this browser.');
      }
      return pilesFromDeck(deck);
    }

    case 'encounter': {
      const cards = cardsOrThrow(await fetchCerebroCards(setsQuery([...link.sets, ...link.aside]), signal));
      const payload = pilesFromEncounter(cards, link);
      if (!payload) throw new ImportError('A set in that encounter was not found. Open the link in the encounter builder to check it.');
      return payload;
    }

    case 'card':
      return loadCard(link.id, signal);

    case 'search': {
      const check = checkSearchText(link.text);
      if (check.status !== 'valid') {
        throw new ImportError(check.status === 'too-long' ? check.message : 'That search is blank.');
      }
      const { result } = await searchCards(check.text, signal);
      return buildPiles(cardsFromPage(cardsOrThrow(result), { filter: 'search', searchText: check.text, query: link.query }));
    }

    case 'collection': {
      const { filter, type, query } = link;
      if (filter === 'ms') {
        const { cards, copies } = await loadMerlinSet(type, signal);
        return buildPiles(cardsFromPage(cards, { filter, type, query, copies }));
      }
      const cards = cardsOrThrow(await fetchCerebroCards(collectionQuery(filter, type), signal));
      return buildPiles(cardsFromPage(cards, { filter, type, query }));
    }
  }
};
