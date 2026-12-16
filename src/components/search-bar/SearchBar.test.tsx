// @vitest-environment jsdom
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeLocation, resetFakeRouter } from '@/__tests__/support/fakeRouter';
import SearchBar from './SearchBar';

vi.mock('next/router', () => import('@/__tests__/support/fakeRouter'));
beforeEach(() => resetFakeRouter('/'));

const submit = async (text: string) => {
  const user = userEvent.setup();
  render(<SearchBar />);
  const input = screen.getByRole('searchbox', { name: 'Search' });
  await user.click(input);
  await user.paste(text);
  await user.keyboard('{Enter}');
  return input;
};

describe('SearchBar', () => {
  it('keeps an explicit sort but drops filters when starting a new search', async () => {
    resetFakeRouter('/cards/[filter]/[type]', { filter: 'si', type: 'x', sort: 'cost', kind: 'Ally' });
    await submit('web');
    expect(fakeLocation()).toEqual({ pathname: '/search', query: { query: 'web', sort: 'cost' } });
  });

  it('explains an oversized search beside the field and does not navigate', async () => {
    const input = await submit('a'.repeat(201));
    expect(fakeLocation().pathname).toBe('/');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').id).toBe(input.getAttribute('aria-describedby'));
  });

  it('ignores a search made only of quoted spaces', async () => {
    await submit('"   "');
    expect(fakeLocation().pathname).toBe('/');
  });
});
