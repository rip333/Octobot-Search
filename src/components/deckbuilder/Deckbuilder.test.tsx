// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawPile } from '@/deck/draw';
import { EMPTY_DRAFT } from '@/deck/draft';
import { chooseHero, EMPTY_DECK } from '@/deck/deck';
import { LEGACY_DECK_KEY, LIBRARY_KEY, libraryWith } from '@/deck/library';
import { heroById } from '@/utils/cardCatalog';
import Deckbuilder from './Deckbuilder';

/** Turns the chooser's pages to a hero, named by hero or alter ego. */
const heroTile = (name: string) => {
  const heroes = within(screen.getByRole('list', { name: 'Heroes' }));
  for (;;) {
    const tile = heroes.queryByRole('button', { name: new RegExp(name) });
    if (tile) return tile;
    fireEvent.click(screen.getByRole('button', { name: 'Next page of heroes' }));
  }
};
const choose = (name: string) => {
  const change = screen.queryByRole('button', { name: 'Change hero' });
  if (change) fireEvent.click(change);
  const first = screen.queryByRole('button', { name: 'Previous page of heroes' }) as HTMLButtonElement | null;
  while (first && !first.disabled) fireEvent.click(first);
  fireEvent.click(heroTile(name));
};
const show = (view: RegExp) => fireEvent.click(within(screen.getByRole('group', { name: 'Deck view' })).getByRole('button', { name: view }));
const stored = () => JSON.parse(localStorage.getItem(LIBRARY_KEY)!).decks[0].draft.deck;
const row = (id: string) => document.querySelector<HTMLElement>(`[data-row="${id}"]`)!;

// Below the wide layout the pool shows 60 rows a page. The wide one pages by height, which jsdom cannot measure.
vi.setConfig({ testTimeout: 30_000 });

// Most tests here use the list's own controls, so they start from that choice.
beforeEach(() => {
  localStorage.setItem('octobot-deck-images', 'false');
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('saved decks', () => {
  it('leaves a deck it cannot read exactly as stored, says so, and offers no Play', () => {
    const library = libraryWith(EMPTY_DRAFT, 1, 'a');
    const raw = JSON.stringify({
      ...library, decks: [{ ...library.decks[0], draft: { deck: { version: 2, cards: { '01087': 2 }, aspects: [] } } }],
    });
    localStorage.setItem(LIBRARY_KEY, raw);
    render(<Deckbuilder />);
    choose('Logan');
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(raw);
    expect(screen.getByRole('alert').textContent).toMatch(/left exactly as stored/);
    expect(screen.queryByRole('link', { name: 'Play this deck' })).toBeNull();
  });

  it('stays stuck on a deck it cannot read only until the player agrees to delete it', () => {
    const good = libraryWith({ ...EMPTY_DRAFT, deck: chooseHero(EMPTY_DECK, 'wolverine') }, 1, 'a');
    // The bad card is in a deck the page never shows.
    const hidden = { ...good.decks[0], id: 'b', draft: { ...EMPTY_DRAFT, deck: { ...EMPTY_DECK, cards: { '99999': 1 } } } };
    const raw = JSON.stringify({ ...good, decks: [...good.decks, hidden] });
    localStorage.setItem(LIBRARY_KEY, raw);
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<Deckbuilder />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear deck' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(raw);

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Clear deck' }));
    expect(JSON.parse(localStorage.getItem(LIBRARY_KEY)!).decks).toHaveLength(1);
    choose('Peter Parker');
    expect(stored().heroId).toBe('spider_man');
    cleanup();
    render(<Deckbuilder />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('link', { name: 'Play this deck' })).toBeTruthy();
  });

  it('never offers to delete decks saved by a newer version', () => {
    const raw = JSON.stringify({ version: 2, decks: [] });
    localStorage.setItem(LIBRARY_KEY, raw);
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    render(<Deckbuilder />);
    choose('Logan');
    fireEvent.click(screen.getByRole('button', { name: 'Clear deck' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(localStorage.getItem(LIBRARY_KEY)).toBe(raw);
  });

  it('opens a saved deck directly and asks for a hero only when the deck is empty', () => {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(libraryWith({ ...EMPTY_DRAFT, deck: chooseHero(EMPTY_DECK, 'wolverine') }, 1, 'a')));
    render(<Deckbuilder />);
    expect(screen.queryByRole('heading', { name: 'Choose a hero' })).toBeNull();
    expect(screen.getByRole('list', { name: 'Cards to add' })).toBeTruthy();
    // Nothing to say while the deck is being saved.
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a shared deck link', () => {
  const link = { hero: 'jubilee', cards: '01088x2' };
  const save = () => localStorage.setItem(LIBRARY_KEY, JSON.stringify(
    libraryWith({ ...EMPTY_DRAFT, deck: chooseHero(EMPTY_DECK, 'wolverine') }, 1, 'a')));

  it('opens at once when there is no deck to lose', () => {
    const settled = vi.fn();
    render(<Deckbuilder link={link} onLinkSettled={settled} />);
    expect(stored()).toMatchObject({ heroId: 'jubilee', cards: { '01088': 2 } });
    expect(settled).toHaveBeenCalled();
  });

  it('never replaces a saved deck without asking, and undo brings that deck back', () => {
    save();
    const settled = vi.fn();
    render(<Deckbuilder link={link} onLinkSettled={settled} />);
    expect(stored().heroId).toBe('wolverine');
    expect(settled).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open shared deck' }));
    expect(stored().heroId).toBe('jubilee');
    expect(settled).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(stored().heroId).toBe('wolverine');
  });

  it('keeps the saved deck when asked to', () => {
    save();
    render(<Deckbuilder link={link} />);
    fireEvent.click(screen.getByRole('button', { name: 'Keep my deck' }));
    expect(stored().heroId).toBe('wolverine');
    expect(screen.queryByRole('group', { name: 'Shared deck' })).toBeNull();
  });
});

describe('the wide layout', () => {
  it('never draws the whole catalog while the list waits to be measured', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(libraryWith({ ...EMPTY_DRAFT, deck: chooseHero(EMPTY_DECK, 'wolverine') }, 1, 'a')));
    render(<Deckbuilder />);
    const rows = document.querySelectorAll('[data-row^="pool:"]').length;
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThanOrEqual(60);
  });
});

describe('the pool as card images', () => {
  const images = () => fireEvent.click(screen.getByRole('button', { name: 'Images' }));
  const tile = () => row('pool:01084').querySelector('button')!;
  const nickFury = () => {
    choose('Logan');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nick fury' } });
  };

  it('adds on click up to the limit, removes on right-click, and keeps the browser menu away', () => {
    render(<Deckbuilder />);
    nickFury();
    images();
    expect(tile().querySelector('img')).toBeTruthy();
    expect(tile().textContent).toBe('');
    // At zero there is nothing to remove, but the menu still must not open.
    expect(fireEvent.contextMenu(tile())).toBe(false);
    expect(stored().cards).toEqual({});
    fireEvent.click(tile());
    expect(stored().cards).toEqual({ '01084': 1 });
    expect(tile().textContent).toBe('1/1');
    fireEvent.click(tile());
    expect(stored().cards).toEqual({ '01084': 1 });
    fireEvent.contextMenu(tile());
    expect(stored().cards).toEqual({});
  });

  it('says what Space does in each view', () => {
    render(<Deckbuilder />);
    choose('Logan');
    const space = () => screen.getByText('Space').closest('div')!.textContent;
    expect(space()).toBe('SpaceShow or hide the picture');
    images();
    expect(space()).toBe('SpaceAdd one');
  });

  it('never lowers a count over the limit on a click', () => {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(libraryWith(
      { ...EMPTY_DRAFT, deck: { ...chooseHero(EMPTY_DECK, 'wolverine'), cards: { '01084': 3 } } }, 1, 'a')));
    render(<Deckbuilder />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nick fury' } });
    images();
    fireEvent.click(tile());
    expect(stored().cards).toEqual({ '01084': 3 });
  });

  it('is the first view, and a choice of the list is kept after a reload', () => {
    localStorage.removeItem('octobot-deck-images');
    render(<Deckbuilder />);
    nickFury();
    expect(screen.getByRole('button', { name: 'Images' }).getAttribute('aria-pressed')).toBe('true');
    expect(tile().querySelector('img')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    cleanup();
    render(<Deckbuilder />);
    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-row^="pool:"] [aria-label^="More for"]')).toBeTruthy();
  });
});

describe('choosing a hero', () => {
  it('keeps the deck until a hero is chosen, and undo brings the old hero back', () => {
    render(<Deckbuilder />);
    choose('Peter Parker');
    fireEvent.click(screen.getByRole('button', { name: 'Change hero' }));
    const current = screen.getByRole('button', { name: 'Spider-Man Peter Parker' });
    expect(current.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(current);
    expect(stored().heroId).toBe('spider_man');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(stored().heroId).toBe('spider_man');
    choose('Logan');
    expect(stored().heroId).toBe('wolverine');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(stored().heroId).toBe('spider_man');
  });

  it('says what there is to fix only once the hero is chosen', () => {
    render(<Deckbuilder />);
    const toFix = () => screen.queryByRole('button', { name: /to fix$/ });
    expect(toFix()).toBeNull();
    choose('Logan');
    expect(toFix()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change hero' }));
    expect(toFix()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(toFix()).toBeTruthy();
  });

  it('shows initials when the portrait fails', () => {
    render(<Deckbuilder />);
    const tile = heroTile('Black Panther Shuri');
    fireEvent.error(tile.querySelector('img')!);
    expect(tile.querySelector('img')).toBeNull();
    expect(within(tile).getByText('BP')).toBeTruthy();
  });
});

describe('clearing the deck', () => {
  const clear = () => screen.getByRole('button', { name: 'Clear deck' }) as HTMLButtonElement;
  const addFirst = () => fireEvent.click(document.querySelector('[data-row^="pool:"] [aria-label^="Add "]')!);

  it('starts over at the hero chooser, and one undo brings the hero and cards back', () => {
    render(<Deckbuilder />);
    expect(clear().disabled).toBe(true);
    choose('Logan');
    addFirst();
    const before = stored();
    expect(Object.keys(before.cards)).toHaveLength(1);
    fireEvent.click(clear());
    expect(stored()).toEqual(EMPTY_DECK);
    expect(JSON.parse(localStorage.getItem(LEGACY_DECK_KEY)!)).toEqual(EMPTY_DECK);
    expect(screen.getByRole('heading', { name: 'Choose a hero' })).toBeTruthy();
    expect(clear().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(stored()).toEqual(before);
    expect(screen.queryByRole('heading', { name: 'Choose a hero' })).toBeNull();
  });

  it('comes back with Ctrl+Z from the hero chooser, but not while a hero is changed', () => {
    render(<Deckbuilder />);
    choose('Logan');
    addFirst();
    const before = stored();
    const undo = () => fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Change hero' }));
    undo();
    expect(stored()).toEqual(before);
    fireEvent.click(clear());
    expect(stored()).toEqual(EMPTY_DECK);
    undo();
    expect(stored()).toEqual(before);
    expect(screen.queryByRole('heading', { name: 'Choose a hero' })).toBeNull();
  });

  it('asks for a hero again after a deck built without one', () => {
    render(<Deckbuilder />);
    fireEvent.click(screen.getByRole('button', { name: 'Build without a hero' }));
    addFirst();
    fireEvent.click(clear());
    expect(screen.getByRole('heading', { name: 'Choose a hero' })).toBeTruthy();
  });
});

describe('the deck as card images', () => {
  const layers = (id: string) => row(id).querySelectorAll('img').length;

  it('stacks one image per copy, adds on click up to the limit, and removes on right-click or with the button', () => {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(libraryWith(
      { ...EMPTY_DRAFT, deck: { ...chooseHero(EMPTY_DECK, 'wolverine'), cards: { '01088': 1, '01087': 2 } } }, 1, 'a')));
    render(<Deckbuilder />);
    const haymaker = () => row('deck:01087').querySelector('button')!;
    expect(layers('deck:01088')).toBe(1);
    expect(layers('deck:01087')).toBe(2);
    fireEvent.click(haymaker());
    fireEvent.click(haymaker());
    expect(stored().cards['01087']).toBe(3);
    expect(layers('deck:01087')).toBe(3);
    expect(fireEvent.contextMenu(haymaker())).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Remove one Haymaker' }));
    expect(layers('deck:01087')).toBe(1);
    fireEvent.contextMenu(haymaker());
    expect(row('deck:01087')).toBeNull();
    expect(stored().cards).toEqual({ '01088': 1 });
  });

  it('never lowers a count over the limit on a click, and shows it is over', () => {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(libraryWith(
      { ...EMPTY_DRAFT, deck: { ...chooseHero(EMPTY_DECK, 'wolverine'), cards: { '01084': 3 } } }, 1, 'a')));
    render(<Deckbuilder />);
    fireEvent.click(row('deck:01084').querySelector('button')!);
    expect(stored().cards).toEqual({ '01084': 3 });
    expect(within(row('deck:01084')).getByText('3/1')).toBeTruthy();
  });

  it('shows the identity, kit, nemesis set and obligation beside the chosen cards, none of them editable', () => {
    render(<Deckbuilder />);
    choose('Peter Parker');
    const hero = screen.getByRole('group', { name: 'Hero cards' });
    for (const id of ['01001A', '01001B', '01003', '01167', '01165']) expect(hero.contains(row(`kit:${id}`)), id).toBe(true);
    expect(layers('kit:01005')).toBe(3);
    expect(within(hero).queryByRole('button', { name: /^(Add|Remove)/ })).toBeNull();
    fireEvent.click(within(hero).getByRole('button', { name: /Nemesis set/ }));
    expect(row('kit:01167')).toBeNull();
  });
});

describe('a hero kit', () => {
  it('never becomes player cards after a hero change, in the deck, the export or Play', () => {
    render(<Deckbuilder />);
    choose('Peter Parker');
    fireEvent.click(row('kit:01003').querySelector('button')!);
    expect(document.querySelector('[data-hover-card="01003"]')).toBeTruthy();
    choose('Logan');
    expect(document.querySelector('[data-hover-card]')).toBeNull();
    fireEvent.keyDown(window, { key: '2' });
    expect(stored().cards).toEqual({});
    expect(JSON.parse(localStorage.getItem(LEGACY_DECK_KEY)!).cards).toEqual({});
    show(/^Export/);
    expect(screen.queryByDisplayValue(/Backflip/)).toBeNull();
  });

  it('drops its selection and preview when undo changes the hero', () => {
    render(<Deckbuilder />);
    choose('Peter Parker');
    choose('Logan');
    const [first] = heroById('wolverine')!.kit;
    fireEvent.click(row(`kit:${first.id}`).querySelector('button')!);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(document.querySelector('[data-hover-card]')).toBeNull();
    expect(document.querySelector('[data-selected]')).toBeNull();
  });
});

describe('the test hand', () => {
  const pileSize = (id: string) => drawPile(chooseHero(EMPTY_DECK, id)).length;

  it('is gone after a hero of the same pile size replaces the deck, and after undo', () => {
    expect(pileSize('spider_man')).toBe(pileSize('wolverine'));
    render(<Deckbuilder />);
    choose('Peter Parker');
    show(/^Hand/);
    fireEvent.click(screen.getByRole('button', { name: 'Draw a hand' }));
    fireEvent.change(screen.getByLabelText('Card or group'), { target: { value: 'card:01003' } });
    expect(screen.getByRole('list', { name: 'Hand' })).toBeTruthy();
    choose('Logan');
    expect(screen.queryByRole('list', { name: 'Hand' })).toBeNull();
    expect((screen.getByLabelText('Card or group') as HTMLSelectElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Draw a hand' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByRole('list', { name: 'Hand' })).toBeNull();
  });

  it('stays gone when the deck changes and changes back without a redraw', () => {
    render(<Deckbuilder />);
    choose('Logan');
    show(/^Hand/);
    fireEvent.click(screen.getByRole('button', { name: 'Draw a hand' }));
    fireEvent.click(within(screen.getByRole('list', { name: 'Hand' })).getAllByRole('button')[0]);
    fireEvent.click(document.querySelector('[data-row^="pool:"] [aria-label^="Add "]')!);
    expect(screen.queryByRole('list', { name: 'Hand' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByRole('list', { name: 'Hand' })).toBeNull();
    expect(screen.getByText(/that hand is gone/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Draw a hand' }));
    expect(screen.getByRole('list', { name: 'Hand' }).querySelector('[aria-pressed="true"]')).toBeNull();
    expect(screen.queryByText(/that hand is gone/)).toBeNull();
  });

  it('stays when only a filter or a tag changes', () => {
    render(<Deckbuilder />);
    choose('Peter Parker');
    fireEvent.click(document.querySelector('[data-row^="pool:"] [aria-label^="More for"]')!);
    show(/^Hand/);
    fireEvent.click(screen.getByRole('button', { name: 'Draw a hand' }));
    const hand = screen.getByRole('list', { name: 'Hand' }).innerHTML;
    fireEvent.click(document.querySelector('[data-row^="pool:"] [aria-label^="More for"]')!);
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'ramp' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    expect(screen.getByRole('list', { name: 'Tags' })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'haymaker' } });
    expect(screen.getByRole('list', { name: 'Hand' }).innerHTML).toBe(hand);
  });
});
