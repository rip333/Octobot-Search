import { CerebroField, OFFICIAL_ONLY, all, any, officialFieldQuery, predicate, serializeCerebroQuery } from './cerebroQuery';
import { BrowseFilter } from './routeParams';

const CEREBRO_FIELDS: Record<Exclude<BrowseFilter, 'ms'>, CerebroField> = {
  si: 'setId',
  usi: 'setId',
  pi: 'packId',
  cl: 'classification',
  type: 'cardType',
};

/** The Cerebro query behind a `/cards/[filter]/[type]` page. Merlin sets have none. */
export const collectionQuery = (filter: Exclude<BrowseFilter, 'ms'>, type: string): string =>
  officialFieldQuery(CEREBRO_FIELDS[filter], type, filter !== 'usi');

/** Every official card in any of these sets, in one request. */
export const setsQuery = (ids: string[]): string =>
  serializeCerebroQuery(all(any(...ids.map(id => predicate('setId', id))), OFFICIAL_ONLY));
