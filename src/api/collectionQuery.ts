import { CerebroField, officialFieldQuery } from './cerebroQuery';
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
