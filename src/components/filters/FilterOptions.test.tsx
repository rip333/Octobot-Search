// @vitest-environment jsdom
import React, { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CardFilterState } from '@/utils/cardFilters';
import FilterOptions from './FilterOptions';

const FACETS = { classifications: ['Justice', 'Player'], types: ['Ally', 'Event'], traits: ['Avenger', 'Spy'] };
const NONE: CardFilterState = { classifications: [], types: [], traits: [], sortBy: 'name' };
const onChange = vi.fn<(filters: CardFilterState) => void>();

const Panel: React.FC = () => {
  const [filters, setFilters] = useState(NONE);
  const change = (next: CardFilterState) => {
    onChange(next);
    setFilters(next);
  };
  return <FilterOptions facets={FACETS} canSortByRelevance={false} filters={filters} onFiltersChange={change} />;
};

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const expanded = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-expanded');

describe('the filter panel', () => {
  it.each([
    ['classifications', 'Justice'],
    ['types', 'Ally'],
    ['traits', 'Spy'],
  ] as const)('adds and removes a value in %s, and leaves the other groups alone', async (group, value) => {
    render(<Panel />);
    await press(/^Filters/);
    await press(value);
    expect(onChange).toHaveBeenLastCalledWith({ ...NONE, [group]: [value] });
    await press(`Remove ${value} filter`);
    expect(onChange).toHaveBeenLastCalledWith(NONE);
  });

  it('counts every group and clears them together', async () => {
    render(<Panel />);
    await press(/^Filters/);
    for (const value of ['Justice', 'Ally', 'Event', 'Spy']) await press(value);
    expect(within(screen.getByRole('button', { name: /^Filters/ })).getByText('4')).toBeTruthy();
    await press('Clear all');
    expect(onChange).toHaveBeenLastCalledWith(NONE);
  });

  it('keeps a closed group closed when the panel closes and opens again', async () => {
    render(<Panel />);
    await press(/^Filters/);
    await press('Type');
    await press(/^Filters/);
    await press(/^Filters/);
    expect([expanded('Classification'), expanded('Type'), expanded('Traits')]).toEqual(['true', 'false', 'true']);
  });
});
