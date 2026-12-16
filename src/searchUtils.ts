// searchUtils.ts

import type { NextRouter } from "next/router";
import {
    CerebroExpression,
    CerebroField,
    OFFICIAL_ONLY,
    all,
    any,
    predicate,
    serializeCerebroQuery,
} from "@/api/cerebroQuery";
import { checkSearchText, tokenizeSearchText } from "@/utils/searchText";
import { sortFromQuery } from "@/utils/filterQuery";

/** Free-text fields a search term is matched against. */
const TEXT_SEARCH_FIELDS: readonly CerebroField[] = ['rules', 'name', 'subname'];

export type SearchJoinOperator = 'and' | 'or';

/**
 * Builds a Cerebro expression for one term: any free-text field may match, and
 * traits may match too once punctuation and digits are stripped. Terms with no
 * letters contribute no trait clause rather than an empty one.
 */
const termExpression = (token: string): CerebroExpression => {
    const clauses: CerebroExpression[] = TEXT_SEARCH_FIELDS.map(field => predicate(field, token));
    const traitToken = token.replace(/[^\p{L}]/gu, '');

    if (traitToken) clauses.push(predicate('trait', traitToken));

    return any(...clauses);
};

/**
 * Serializes a user's search text into a Cerebro query. Values are escaped by
 * the shared query builder and the official-only predicate is always applied
 * here, so callers never choose a card origin.
 *
 * Throws on text `checkSearchText` refuses: a blank search would otherwise match
 * every official card.
 */
export const createSearchQuery = (
    searchString: string,
    joinOperator: SearchJoinOperator = 'and',
): string => {
    if (checkSearchText(searchString).status !== 'valid') {
        throw new Error('Search text must pass checkSearchText before a query is built.');
    }

    const terms = tokenizeSearchText(searchString).map(termExpression);
    const combined = joinOperator === 'and' ? all(...terms) : any(...terms);

    return serializeCerebroQuery(all(combined, OFFICIAL_ONLY));
};

/** Starts a new search. An explicit sort is a stated preference and carries over; filters do not. */
export const handleSearch = (query: string, router: NextRouter) => {
    const sort = sortFromQuery(router.query);
    return router.push({
        pathname: '/search',
        query: sort ? { query, sort } : { query },
    });
};
