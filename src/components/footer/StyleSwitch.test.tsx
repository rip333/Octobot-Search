// @vitest-environment jsdom
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RESTORE_STYLE_SCRIPT } from '@/utils/siteStyle';
import StyleSwitch from './StyleSwitch';

const root = document.documentElement;
const choice = (name: 'Hero' | 'Villain') => screen.getByRole('button', { name });
const chosen = () => (['Hero', 'Villain'] as const).filter(name => choice(name).getAttribute('aria-pressed') === 'true');
/** What the next page load does before anything is drawn. */
const reload = () => {
  root.dataset.style = 'marathon';
  document.head.innerHTML = '<meta name="theme-color" content="#000000">';
  new Function(RESTORE_STYLE_SCRIPT)();
};

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  reload();
});

describe('StyleSwitch', () => {
  it('starts on Villain, and the choice outlives a reload both ways', async () => {
    render(<StyleSwitch />);
    expect(chosen()).toEqual(['Villain']);

    await userEvent.click(choice('Hero'));
    expect(chosen()).toEqual(['Hero']);
    reload();
    expect(root.dataset.style).toBeUndefined();
    expect(document.querySelector('meta')?.content).toBe('#001126');

    await userEvent.click(choice('Villain'));
    expect(chosen()).toEqual(['Villain']);
    reload();
    expect(root.dataset.style).toBe('marathon');
    expect(document.querySelector('meta')?.content).toBe('#000000');
  });

  it('still changes the page when the browser refuses to store the choice', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(<StyleSwitch />);
    await userEvent.click(choice('Hero'));
    expect(root.dataset.style).toBeUndefined();
  });
});
