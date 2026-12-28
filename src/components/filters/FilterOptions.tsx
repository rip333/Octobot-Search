import React, { useState } from 'react';
import styles from './FilterOptions.module.css';
import {
    CardFacets,
    CardFilterState,
    CardSortKey,
    isCardSortKey,
    toggleClassification,
    toggleValue,
} from '@/utils/cardFilters';
import { clearedFilters } from '@/utils/filterQuery';
import { Funnel } from "@phosphor-icons/react";

interface FilterOptionsProps {
    facets: CardFacets;
    /** Offers the relevance sort; only meaningful for search results. */
    canSortByRelevance: boolean;
    filters: CardFilterState;
    onFiltersChange: (filters: CardFilterState) => void;
}

const RELEVANCE_OPTION: { value: CardSortKey; label: string } = { value: 'relevance', label: 'Relevance' };

const SORT_OPTIONS: Array<{ value: CardSortKey; label: string }> = [
    { value: 'id', label: 'Oldest release' },
    { value: 'newest', label: 'Newest release' },
    { value: 'name', label: 'Name' },
    { value: 'cost', label: 'Cost (low to high)' },
    { value: 'attack', label: 'Attack (high to low)' },
    { value: 'thwart', label: 'Thwart (high to low)' },
    { value: 'health', label: 'Health (high to low)' },
    // Resources are icons, so this groups by icon rather than comparing values.
    { value: 'resource', label: 'Resource icon' },
];

type GroupKey = 'classifications' | 'types' | 'traits';

const GROUPS: Array<{ key: GroupKey; label: string }> = [
    { key: 'classifications', label: 'Classification' },
    { key: 'types', label: 'Type' },
    { key: 'traits', label: 'Traits' },
];

const ActiveChip: React.FC<{ value: string; onRemove: () => void }> = ({ value, onRemove }) => (
    <span className={styles.activeChip}>
        {value}
        <button type="button" className={styles.chipRemove} aria-label={`Remove ${value} filter`} onClick={onRemove}>
            ×
        </button>
    </span>
);

interface FilterGroupProps {
    label: string;
    values: string[];
    selected: string[];
    open: boolean;
    onOpen: () => void;
    onToggle: (value: string) => void;
}

const FilterGroup: React.FC<FilterGroupProps> = ({ label, values, selected, open, onOpen, onToggle }) => (
    <div className={styles.filterGroup}>
        <button className={styles.filterSectionToggle} onClick={onOpen} aria-expanded={open} type="button">
            <span className={styles.filterGroupLabel}>{label}</span>
            <span className={styles.sectionChevron} aria-hidden="true">{open ? '▲' : '▼'}</span>
        </button>
        {open && (
            <div className={styles.chipContainer}>
                {values.map(value => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={selected.includes(value)}
                        className={selected.includes(value) ? styles.chipActive : styles.chip}
                        onClick={() => onToggle(value)}
                    >
                        {value}
                    </button>
                ))}
            </div>
        )}
    </div>
);

const FilterOptions: React.FC<FilterOptionsProps> = ({ facets, canSortByRelevance, filters, onFiltersChange }) => {
    const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
    /** Kept here, so closing the whole panel does not open its groups again. */
    const [closedGroups, setClosedGroups] = useState<string[]>([]);

    const sortOptions = canSortByRelevance ? [RELEVANCE_OPTION, ...SORT_OPTIONS] : SORT_OPTIONS;

    const toggle = (key: GroupKey, value: string) =>
        onFiltersChange({ ...filters, [key]: (key === 'classifications' ? toggleClassification : toggleValue)(filters[key], value) });
    const clearAllFilters = () =>
        onFiltersChange(clearedFilters(filters.sortBy));

    const totalActiveFilters = GROUPS.reduce((sum, { key }) => sum + filters[key].length, 0);
    const hasActiveFilters = totalActiveFilters > 0;

    return (
        <div className={styles.container}>
            <div className={styles.quickFiltersBar}>
                <div className={styles.quickFilterItem}>
                    <label htmlFor="sort-select" className={styles.quickLabel}>Sort:</label>
                    <select
                        id="sort-select"
                        value={filters.sortBy}
                        onChange={event => {
                            const next = event.target.value;
                            if (isCardSortKey(next)) onFiltersChange({ ...filters, sortBy: next });
                        }}
                        className={styles.compactDropdown}
                    >
                        {sortOptions.map(option => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                    </select>
                </div>
                <button
                    type="button"
                    className={styles.advancedFiltersToggle}
                    onClick={() => setAdvancedFiltersOpen(!advancedFiltersOpen)}
                    aria-expanded={advancedFiltersOpen}
                >
                    <Funnel size={16} weight="bold" aria-hidden="true" />
                    <span>Filters</span>
                    {hasActiveFilters && <span className={styles.filterBadge}>{totalActiveFilters}</span>}
                    <span className={styles.chevron} aria-hidden="true">{advancedFiltersOpen ? '▲' : '▼'}</span>
                </button>
            </div>

            {hasActiveFilters && (
                <div className={styles.activeFiltersSummary}>
                    <span className={styles.summaryLabel}>Active filters:</span>
                    {GROUPS.flatMap(({ key }) => filters[key].map(value => (
                        <ActiveChip key={`${key}:${value}`} value={value} onRemove={() => toggle(key, value)} />
                    )))}
                    <button type="button" className={styles.clearAll} onClick={clearAllFilters}>Clear all</button>
                </div>
            )}

            {advancedFiltersOpen && (
                <div className={styles.advancedFiltersPanel}>
                    <p className={styles.filterHint}>
                        Within a group, a card matches if it has <strong>any</strong> selected value.
                        Groups combine: a card must match every group you filter on.
                    </p>

                    {GROUPS.filter(({ key }) => facets[key].length > 1).map(({ key, label }) => (
                        <FilterGroup
                            key={key}
                            label={label}
                            values={facets[key]}
                            selected={filters[key]}
                            open={!closedGroups.includes(key)}
                            onOpen={() => setClosedGroups(closed => toggleValue(closed, key))}
                            onToggle={value => toggle(key, value)}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

export default FilterOptions;
