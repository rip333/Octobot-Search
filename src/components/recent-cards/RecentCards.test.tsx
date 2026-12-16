// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

const KEY = 'octobot-recent-cards';

/** A fresh module is what a new page load sees. */
const load = async () => {
  vi.resetModules();
  const { default: RecentCards } = await import('./RecentCards');
  const { rememberCard } = await import('@/utils/recentCards');
  return { RecentCards, rememberCard };
};
const names = () => screen.queryAllByRole('link').map(link => link.textContent);

beforeEach(() => localStorage.clear());

it('lists opened cards newest first, once each, up to ten, and keeps them', async () => {
  const { RecentCards, rememberCard } = await load();
  const { unmount } = render(<RecentCards />);
  expect(names()).toEqual([]);

  act(() => {
    for (let number = 1; number <= 12; number += 1) rememberCard({ Id: `0100${number}`, Name: `Card ${number}`, Subname: "" });
    rememberCard({ Id: '01005', Name: 'Nick Fury', Subname: 'Spy' });
  });
  expect(names()).toHaveLength(10);
  expect(names().slice(0, 2)).toEqual(['Nick Fury (Spy)', 'Card 12']);
  unmount();

  const reloaded = await load();
  render(<reloaded.RecentCards />);
  expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe('/card/01005');

  await userEvent.click(screen.getByRole('button', { name: /clear/i }));
  expect(names()).toEqual([]);
  expect(localStorage.getItem(KEY)).toBe('[]');
});

it('ignores damaged or hostile stored data', async () => {
  localStorage.setItem(KEY, JSON.stringify([null, 4, { id: '../../evil', name: 'x' }, { id: '01001', name: 7 }, { id: '01002', name: 'Fine' }]));
  const { RecentCards } = await load();
  render(<RecentCards />);
  expect(names()).toEqual(['Fine']);
});
