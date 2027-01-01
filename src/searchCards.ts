import { fetchCerebroCards } from './api/cerebro';
import { UpstreamResult, isUpstreamFailure } from './api/result';
import { Card } from './models/Card';
import { createSearchQuery } from './searchUtils';

export interface SearchOutcome {
  result: UpstreamResult<Card[]>;
  cerebroQuery: string;
  /** True when no card matched every term and partial matches were requested. */
  isFallback: boolean;
}

const RECENT_LIMIT = 20;
const recent = new Map<string, SearchOutcome>();

/** The site's search: every term must match, then any term if nothing did. */
export const searchCards = async (searchText: string, signal?: AbortSignal): Promise<SearchOutcome> => {
  const known = recent.get(searchText);
  if (known) return known;

  const outcome = await askCerebro(searchText, signal);
  if (!isUpstreamFailure(outcome.result)) {
    recent.set(searchText, outcome);
    if (recent.size > RECENT_LIMIT) recent.delete(recent.keys().next().value!);
  }
  return outcome;
};

const askCerebro = async (searchText: string, signal?: AbortSignal): Promise<SearchOutcome> => {
  const exactQuery = createSearchQuery(searchText, 'and');
  const exact = await fetchCerebroCards(exactQuery, signal);
  if (exact.status !== 'empty') return { result: exact, cerebroQuery: exactQuery, isFallback: false };

  const fallbackQuery = createSearchQuery(searchText, 'or');
  return {
    result: await fetchCerebroCards(fallbackQuery, signal),
    cerebroQuery: fallbackQuery,
    isFallback: true,
  };
};
