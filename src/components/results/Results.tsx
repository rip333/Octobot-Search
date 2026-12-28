import React, { useMemo } from 'react';
import { useRouter } from 'next/router';
import styles from './Results.module.css';
import sharedStyles from '@/styles/Shared.module.css';
import { Card } from "../../models/Card";
import CardImage from "../card-image/CardImage";
import Link from 'next/link';
import FilterOptions from '../filters/FilterOptions';
import { CEREBRO_BASE_URL } from '@/api/cerebro';
import { CardFilterState, CardSortKey, deriveCardFacets, filterAndSortCards } from '@/utils/cardFilters';
import { filtersFromQuery, queryWithFilters } from '@/utils/filterQuery';
import { createMatchExplainer } from '@/utils/searchRelevance';
import CardRulesText from '../card-rules-text/CardRulesText';
import { CardsThree, DownloadSimple, Link as LinkIcon } from '@phosphor-icons/react';

interface ResultsProps {
    results: Array<Card>;
    cerebroQuery?: string;
    detailsEnabled: boolean;
    /** Present only for search: enables relevance order and match explanations. */
    searchText?: string;
}

/*
 * Rendering strategy: plain list, no pagination or virtualization.
 *
 * Measured against live Cerebro: the largest official set is ~15 cards and the
 * largest pack (Core Set) is 209 cards / ~220 kB. Every card image lazy-loads,
 * so off-screen results cost a DOM node and nothing else. Revisit only if real
 * production usage shows result sizes an order of magnitude larger.
 */

const Results: React.FC<ResultsProps> = ({ results, cerebroQuery, detailsEnabled, searchText }) => {
    const router = useRouter();
    const defaultSort: CardSortKey = searchText ? 'relevance' : 'id';
    const facets = useMemo(() => deriveCardFacets(results), [results]);

    // The URL is the only copy of this state, so links, reloads, and the back
    // button all agree. Static pages render before the query string is known.
    const query = router.query;
    const filters = useMemo(() => filtersFromQuery(query, facets, defaultSort), [query, facets, defaultSort]);

    const setFilters = (next: CardFilterState) => {
        void router.push(
            { pathname: router.pathname, query: queryWithFilters(query, next, defaultSort) },
            undefined,
            { shallow: true, scroll: false },
        );
    };

    const visibleCards = useMemo(
        () => filterAndSortCards(results, filters, searchText),
        [results, filters, searchText],
    );
    const explainMatch = useMemo(() => (searchText ? createMatchExplainer(searchText) : null), [searchText]);

    const exportResultsAsJson = () => {
        const dataStr = JSON.stringify(visibleCards, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `card-results-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className={styles.resultsContainer}>
            <div className={styles.toolbar}>
                <FilterOptions
                    facets={facets}
                    canSortByRelevance={defaultSort === 'relevance'}
                    filters={filters}
                    onFiltersChange={setFilters}
                />

                <div className={styles.resultsCount} role="status">
                    {visibleCards.length} {visibleCards.length === 1 ? 'card' : 'cards'}
                </div>
            </div>

            <ul className={styles.resultsList}>
                {visibleCards.map(card => {
                    const match = explainMatch?.(card);
                    return (
                    <li key={card.Id} className={styles.resultItem}>
                        {detailsEnabled ? (
                            <Link href={`/card/${card.Id}`} aria-label={card.Name}>
                                <CardImage card={card} />
                            </Link>
                        ) : (
                            <CardImage card={card} />
                        )}
                        {/* Why this card matched, for screen readers only. */}
                        {match && (
                            <p className={sharedStyles.visuallyHidden}>
                                {match.label}
                                {match.excerpt && <>{': '}<CardRulesText text={match.excerpt} /></>}
                            </p>
                        )}
                    </li>
                    );
                })}
            </ul>

            <div className={styles.utilityButtons}>
                {/* The page address already describes exactly these cards, filters included. */}
                <Link className={styles.utility} href={{ pathname: '/play', query: { add: router.asPath } }}>
                    <CardsThree size={16} weight="bold" aria-hidden="true" />
                    <span>Add to play area</span>
                </Link>

                <button
                    className={styles.utility}
                    onClick={exportResultsAsJson}
                    title="Export filtered results as JSON"
                >
                    <DownloadSimple size={16} weight="bold" aria-hidden="true" />
                    <span>Export JSON</span>
                </button>

                {cerebroQuery && (
                    <a
                        className={styles.utility}
                        href={`${CEREBRO_BASE_URL}/query?${cerebroQuery}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="View API query in new tab"
                    >
                        <LinkIcon size={16} weight="bold" aria-hidden="true" />
                        <span>View API</span>
                    </a>
                )}
            </div>
        </div>
    );
};

export default Results;
