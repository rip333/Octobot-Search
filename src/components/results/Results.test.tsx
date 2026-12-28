// @vitest-environment jsdom
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeLocation, goBack, goForward, resetFakeRouter } from '@/__tests__/support/fakeRouter';
import { makeCard } from '@/__tests__/support/makeCard';
import Results from './Results';

vi.mock('next/router', () => import('@/__tests__/support/fakeRouter'));

const CARDS = [
  makeCard({ Id: '1', Name: 'Alpha', Type: 'Ally', Cost: '3', Rules: 'Gain a web {p}.' }),
  makeCard({ Id: '2', Name: 'Web', Type: 'Event', Cost: '1' }),
];
const linkNames = () => screen.getAllByRole('listitem').map(item => item.querySelector('a')?.getAttribute('aria-label'));
const collection = { filter: 'si', type: 'some-set' };

beforeEach(() => resetFakeRouter('/cards/[filter]/[type]', collection));

describe('result list URL state', () => {
  it('opens a shared URL already filtered and sorted', () => {
    resetFakeRouter('/cards/[filter]/[type]', { ...collection, kind: 'Ally' });
    render(<Results results={CARDS} detailsEnabled />);
    expect(linkNames()).toEqual(['Alpha']);
  });

  it('writes changes to the URL and follows back and forward', async () => {
    const user = userEvent.setup();
    render(<Results results={CARDS} detailsEnabled />);
    expect(linkNames()).toEqual(['Alpha', 'Web']);

    await user.selectOptions(screen.getByLabelText(/sort/i), 'cost');
    expect(linkNames()).toEqual(['Web', 'Alpha']);
    expect(fakeLocation().query).toEqual({ ...collection, sort: 'cost' });

    act(goBack);
    expect(linkNames()).toEqual(['Alpha', 'Web']);
    act(goForward);
    expect(linkNames()).toEqual(['Web', 'Alpha']);
  });
});

describe('release order', () => {
  const RELEASES = ['10002', '02001', '10001'].map(Id => ({ ...CARDS[0], Id, Name: Id }));

  it.each([
    ['a collection', undefined],
    ['a search', 'alpha'],
  ])('sorts %s by newest or oldest release', async (_, searchText) => {
    const user = userEvent.setup();
    render(<Results results={RELEASES} detailsEnabled searchText={searchText} />);
    await user.selectOptions(screen.getByLabelText(/sort/i), 'Newest release');
    expect(linkNames()).toEqual(['10001', '10002', '02001']);
    await user.selectOptions(screen.getByLabelText(/sort/i), 'Oldest release');
    expect(linkNames()).toEqual(['02001', '10001', '10002']);
  });
});

describe('search-only behavior', () => {
  it('defaults to relevance and explains matches without renaming links', () => {
    resetFakeRouter('/search', { query: 'web' });
    render(<Results results={CARDS} detailsEnabled searchText="web" />);

    expect(linkNames()).toEqual(['Web', 'Alpha']);
    expect(screen.getByLabelText<HTMLSelectElement>(/sort/i).value).toBe('relevance');
    expect(screen.getByText('Exact name').className).toContain('visuallyHidden');
    expect(screen.getAllByRole('listitem')[1].textContent).toContain('Rules: Gain a web p.');
  });

  it('offers neither relevance nor explanations when browsing', () => {
    render(<Results results={CARDS} detailsEnabled />);
    expect(screen.queryByRole('option', { name: 'Relevance' })).toBeNull();
    expect(screen.queryByText('Exact name')).toBeNull();
  });
});
