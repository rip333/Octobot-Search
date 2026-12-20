import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';

const pool = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Cards', exact: true }) });
const row = (page: Page, name: string, list = 'pool') => page.locator(`[data-row^="${list}:"]`)
  .filter({ has: page.getByText(name, { exact: true }) }).first();
const image = (page: Page) => page.locator('[data-hover-card]');
const chip = (page: Page, name: string) => pool(page).getByRole('button', { name, exact: true });
const search = (page: Page) => pool(page).getByRole('searchbox', { name: 'Name, trait or card text' });
const inspector = (page: Page) => page.locator('[data-inspected]');
const deckSize = (page: Page) => page.getByRole('status', { name: 'Deck size' });
/** Every player card, whatever the deck allows. */
const open = async (page: Page) => {
  await page.goto('/deckbuilder');
  await chip(page, 'All cards').click();
};
const pressed = (page: Page, rowName: string, list: string) =>
  row(page, rowName, list).locator('[aria-pressed="true"]').last();

/** Between the floating image and the wide inspector, the layout changes at 1200 pixels. */
const MIDDLE = { width: 1100, height: 800 };

test('the mouse over a row shows that card without covering its name or buttons', async ({ page }) => {
  await page.setViewportSize(MIDDLE);
  await open(page);
  await search(page).fill('nick fury');
  const nick = row(page, 'Nick Fury');
  await nick.hover();
  await expect(image(page)).toBeInViewport({ ratio: 1 });

  const picture = (await image(page).boundingBox())!;
  const name = (await nick.getByText('Nick Fury', { exact: true }).boundingBox())!;
  const add = (await nick.getByRole('button', { name: 'Add Nick Fury' }).boundingBox())!;
  expect(picture.x).toBeGreaterThanOrEqual(name.x + 60);
  expect(picture.x + picture.width).toBeLessThanOrEqual(add.x);

  await nick.getByRole('button', { name: 'Add Nick Fury' }).click();
  await expect(image(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(image(page)).toHaveCount(0);

  await nick.hover({ position: { x: 5, y: 5 } });
  await page.mouse.move(5, 5);
  await expect(image(page)).toHaveCount(0);
});

test('the image goes when a filter removes the row under the mouse', async ({ page }) => {
  await page.setViewportSize(MIDDLE);
  await open(page);
  await search(page).fill('nick fury');
  await row(page, 'Nick Fury').hover();
  await expect(image(page)).toBeVisible();
  await search(page).fill('drop kick');
  await expect(row(page, 'Drop Kick')).toBeVisible();
  await expect(page.locator('[data-hover-card="01084"]')).toHaveCount(0);
});

test('the mouseover image has no empty edge beside the card', async ({ page }) => {
  await page.setViewportSize(MIDDLE);
  await open(page);
  await pool(page).locator('[data-row]').first().hover();
  const { width, height } = (await image(page).boundingBox())!;
  expect(width / height).toBeCloseTo(710 / 1030, 2);
});

test('one search box, cost and resource filters narrow the list together', async ({ page }) => {
  await open(page);
  const count = async () => Number((await pool(page).getByRole('status').textContent())!.split(' ')[0]);
  let previous = await count();
  const narrows = async () => {
    await expect.poll(count).toBeLessThan(previous);
    previous = await count();
    expect(previous).toBeGreaterThan(0);
  };
  await search(page).fill('damage');
  await narrows();
  await search(page).fill('damage attack');
  await narrows();
  await chip(page, 'Cost 2').click();
  await narrows();
  await chip(page, 'Physical').click();
  await narrows();
  await pool(page).getByRole('button', { name: 'Reset filters' }).click();
  await expect(search(page)).toHaveValue('');
  await expect(chip(page, 'Eligible')).toHaveAttribute('aria-pressed', 'true');
});

test('card type chips add up, and turning them off shows everything again', async ({ page }) => {
  await open(page);
  const status = pool(page).getByRole('status');
  const everything = (await status.textContent())!;
  await chip(page, 'Ally').click();
  await expect(chip(page, 'Ally')).toHaveAttribute('aria-pressed', 'true');
  // The mouse is still over the chip: hovering must not hide that it is on.
  await expect(chip(page, 'Ally')).toHaveCSS('background-color', await page.getByRole('button', { name: 'Cards', exact: true, includeHidden: true })
    .evaluate(tab => getComputedStyle(tab).backgroundColor));
  const allies = parseInt((await status.textContent())!, 10);
  await chip(page, 'Event').click();
  await expect.poll(async () => parseInt((await status.textContent())!, 10)).toBeGreaterThan(allies);
  await chip(page, 'Ally').click();
  await chip(page, 'Event').click();
  await expect(status).toHaveText(everything);
});

test('query operators narrow the list and explain mistakes', async ({ page }) => {
  await open(page);
  await search(page).fill('t:ally c<=1 -trait:avenger');
  await expect(pool(page).getByRole('status')).not.toHaveText(/^0 /);
  const types = await pool(page).locator('[data-row] small').evaluateAll(lines => lines.map(line => line.textContent ?? ''));
  expect(types.filter(line => / (Event|Upgrade|Support|Resource)$/.test(line))).toEqual([]);
  await search(page).fill('c<=x');
  await expect(pool(page).getByText(/is not a cost/)).toBeVisible();
});

test('the deck is copied for MarvelCDB with its hero and packs', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/deckbuilder');
  await page.getByText('Export', { exact: true }).click();
  const copy = page.getByRole('button', { name: 'Copy for MarvelCDB' });
  await expect(copy).toBeDisabled();
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await copy.click();
  await expect(page.getByText(/paste it on the import page/)).toBeVisible();
  const text = (await page.evaluate(() => navigator.clipboard.readText())).split(/\r?\n/);
  expect(text[0]).toBe('Spider-Man (Core Set)');
  expect(text).toContain('2x Backflip (Core Set)');
});

test('a tap never leaves a card image behind, and the filters fit a phone', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.route('**/api/card-images/**', route => route.abort());
  await open(page);
  await search(page).fill('nick fury');
  await row(page, 'Nick Fury').getByRole('button', { name: 'Add Nick Fury' }).tap();
  await expect(page.getByRole('button', { name: 'Deck (1)' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(image(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await context.close();
});

test('rows show printed cost and resources, and fall back to text when art fails', async ({ page }) => {
  await page.route('**/api/card-images/**/01087.jpg', route => route.abort());
  await open(page);
  await search(page).fill('haymaker');
  const haymaker = row(page, 'Haymaker');
  await expect(haymaker.getByRole('img', { name: 'Cost 2' })).toBeVisible();
  await expect(haymaker.getByRole('img', { name: 'Resources: Energy' })).toBeVisible();
  await expect(haymaker.getByText('Event', { exact: true })).toBeVisible();
  await search(page).fill('energy');
  await expect(row(page, 'Energy').getByRole('img', { name: 'Resources: Energy, Energy' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('domino');
  await page.getByText(/own cards \(/).click();
  await expect(page.locator('[data-row="kit:40043"]').getByRole('img', { name: 'Resources: Physical, Mental, Energy' })).toBeVisible();
  await search(page).fill('c:x');
  await expect(pool(page).locator('[data-row]').first().getByRole('img', { name: 'Cost X' })).toBeVisible();
  await search(page).fill('t:resource');
  await expect(pool(page).locator('[data-row]').first().getByRole('img', { name: 'No cost' })).toBeVisible();
});

test('card art loads lazily, and only for rows that come into view', async ({ page }) => {
  const images: string[] = [];
  const other: string[] = [];
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/card-images/')) images.push(pathname);
    else if (pathname.startsWith('/api/')) other.push(pathname);
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page);
  await expect(pool(page).locator('[data-row]')).toHaveCount(60);
  await page.waitForTimeout(500);
  const before = new Set(images).size;
  // About 22 rows fit a 1080-pixel screen; their art, and a few just below, load first.
  expect(before).toBeGreaterThan(5);
  expect(before).toBeLessThan(40);
  await pool(page).locator('[data-row]').last().scrollIntoViewIfNeeded();
  await expect.poll(() => new Set(images).size).toBeGreaterThan(before);
  expect(other).toEqual([]);
});

test('the wide workspace shows cards, details and deck side by side', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    await open(page);
    const regions = [pool(page), page.getByRole('complementary', { name: 'Card details' }), page.locator('section[aria-labelledby="deck-heading"]')];
    const columns = await Promise.all(regions.map(async region => (await region.boundingBox())!));
    expect(columns[0].x + columns[0].width).toBeLessThanOrEqual(columns[1].x);
    expect(columns[1].x + columns[1].width).toBeLessThanOrEqual(columns[2].x);
    await pool(page).locator('[data-row]').first().hover();
    await expect(inspector(page)).toBeVisible();
    await expect(image(page)).toHaveCount(0);
    if (viewport.width === 1920) {
      const visible = await pool(page).locator('[data-row]').evaluateAll(rows => rows.filter(element => {
        const { top, bottom } = element.getBoundingClientRect();
        return top >= 0 && bottom <= window.innerHeight;
      }).length);
      expect(visible).toBeGreaterThanOrEqual(15);
    }
  }
});

test('click pins a card in the inspector, Escape unpins it, and dividers resize and remember', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await search(page).fill('haymaker');
  await row(page, 'Haymaker').getByRole('button', { name: /^Haymaker/ }).click();
  await page.mouse.move(5, 5);
  await expect(inspector(page)).toHaveAttribute('data-inspected', '01087');
  await expect(page.getByRole('button', { name: 'Unpin (Esc)' })).toBeVisible();
  await page.locator('h2#pool-heading').click();
  await page.keyboard.press('Escape');
  await expect(inspector(page)).toHaveCount(0);

  const divider = page.getByRole('separator', { name: 'Resize card list' });
  await expect(divider).toHaveAttribute('aria-valuenow', '45');
  await divider.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(divider).toHaveAttribute('aria-valuenow', '49');
  await page.reload();
  await expect(page.getByRole('separator', { name: 'Resize card list' })).toHaveAttribute('aria-valuenow', '49');
  await page.getByRole('separator', { name: 'Resize card list' }).dblclick();
  await expect(page.getByRole('separator', { name: 'Resize card list' })).toHaveAttribute('aria-valuenow', '45');
});

test('Wolverine with Aggression sees Agent Coulson only in All cards, flagged before and after adding', async ({ page }) => {
  await page.goto('/deckbuilder');
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('wolverine');
  await page.getByRole('button', { name: 'Aggression', exact: true }).click();
  await search(page).fill('coulson');
  await expect(pool(page).getByText('No cards match')).toBeVisible();
  await chip(page, 'All cards').click();
  const coulson = row(page, 'Agent Coulson');
  await expect(coulson.getByText('Not allowed: Justice')).toBeVisible();
  await coulson.getByRole('button', { name: 'Add Agent Coulson' }).click();
  await expect(row(page, 'Agent Coulson', 'deck').getByText('Not allowed: Justice')).toBeVisible();
  await expect(page.getByText('Agent Coulson is Justice, which this deck does not use.')).toBeVisible();
  await expect(search(page)).toHaveValue('coulson');
  await page.getByText('Export', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Copy for MarvelCDB' })).toBeEnabled();
});

test('keyboard: add three, change to one, undo and redo in both lists', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.keyboard.press('/');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('haymaker');
  await row(page, 'Haymaker').getByRole('button', { name: /^Haymaker/ }).focus();

  for (const list of ['pool', 'deck']) {
    await page.keyboard.press('3');
    await expect(pressed(page, 'Haymaker', list)).toHaveText('3');
    await page.keyboard.press('1');
    await expect(pressed(page, 'Haymaker', list)).toHaveText('1');
    await page.keyboard.press('Control+z');
    await expect(pressed(page, 'Haymaker', list)).toHaveText('3');
    await page.keyboard.press('Control+Shift+z');
    await expect(pressed(page, 'Haymaker', list)).toHaveText('1');
    await row(page, 'Haymaker', 'deck').getByRole('button', { name: /^Haymaker/ }).focus();
  }
  await expect(search(page)).toHaveValue('haymaker');
});

test('the maybe board holds candidates apart from the deck, and a move undoes on both sides', async ({ page }) => {
  await open(page);
  await search(page).fill('haymaker');
  await row(page, 'Haymaker').getByRole('button', { name: /^Haymaker/ }).focus();
  await page.keyboard.press('m');
  await expect(page.getByRole('heading', { name: 'Maybe board (1)' })).toBeVisible();
  await expect(deckSize(page)).toHaveText('0 of 40-50 cards');
  await page.locator('[data-row="maybe:01087"]').getByRole('button', { name: 'Move to deck' }).click();
  await expect(page.getByRole('heading', { name: 'Maybe board (0)' })).toBeVisible();
  await expect(deckSize(page)).toHaveText('1 of 40-50 cards');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('heading', { name: 'Maybe board (1)' })).toBeVisible();
  await expect(deckSize(page)).toHaveText('0 of 40-50 cards');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Maybe board (1)' })).toBeVisible();
});

test('groups, tags and analysis count copies once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await search(page).fill('haymaker');
  await row(page, 'Haymaker').getByRole('button', { name: '2 Haymaker' }).click();
  await row(page, 'Haymaker').getByRole('button', { name: /^Haymaker/ }).click();
  for (const tag of ['damage', 'core']) {
    await page.getByRole('textbox', { name: 'Tag' }).fill(tag);
    await page.getByRole('button', { name: 'Add tag' }).click();
  }
  await page.getByRole('combobox', { name: 'Group by' }).selectOption('tag');
  await expect(page.getByRole('region', { name: 'core, 2 cards' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'damage, 2 cards' })).toBeVisible();
  await expect(deckSize(page)).toHaveText('2 of 40-50 cards');
  const heading = page.getByRole('button', { name: 'core 2', exact: true });
  await heading.click();
  await expect(heading).toHaveAttribute('aria-expanded', 'false');

  await page.getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByText(/2 cards counted\. Average printed cost: 2\.00 \(4 ÷ 2 cards with a number\)/)).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Energy: 2' })).toBeVisible();
});

test('decks are kept apart: new, switch, duplicate, snapshot, compare and restore', async ({ page }) => {
  await page.goto('/deckbuilder');
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await page.getByRole('button', { name: 'Decks', exact: true }).click();
  await page.getByRole('button', { name: 'Save snapshot' }).click();
  await page.getByRole('button', { name: 'New deck', exact: true }).click();
  await expect(deckSize(page)).toHaveText('0 of 40-50 cards');
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('wolverine');
  await expect(page.getByText('Spider-Man (Peter Parker) · 15 cards')).toBeVisible();

  await page.getByRole('button', { name: 'Open Spider-Man (Peter Parker)' }).click();
  await expect(page.getByRole('combobox', { name: 'Hero' })).toHaveValue('spider_man');
  // Each deck keeps its own undo: this one undoes its hero, not Wolverine's.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('combobox', { name: 'Hero' })).toHaveValue('');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.getByRole('combobox', { name: 'Hero' })).toHaveValue('spider_man');
  await page.getByRole('button', { name: 'Duplicate' }).first().click();
  await expect(page.getByText('Spider-Man (Peter Parker) copy', { exact: true })).toBeVisible();

  await page.getByRole('combobox', { name: 'Before' }).selectOption({ label: 'Spider-Man (Peter Parker): Snapshot 1' });
  await page.getByRole('combobox', { name: 'After' }).selectOption({ label: 'Wolverine (Logan) (current)' });
  await expect(page.getByText('Hero: Spider-Man (Peter Parker) → Wolverine (Logan)')).toBeVisible();
  await expect(page.getByRole('heading', { name: "Hero's own cards (change with the hero)" })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Decks', exact: true }).click();
  await expect(page.locator('[data-active]')).toContainText('Spider-Man (Peter Parker) copy');
  await expect(page.locator('[data-active]').getByText('(open)')).toBeVisible();
});

test('another tab changing the decks stops this one saving and playing', async ({ page, context }) => {
  await page.goto('/deckbuilder');
  await expect(page.getByRole('link', { name: 'Play this deck' })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await expect(page.getByRole('link', { name: 'Play this deck' })).toBeVisible();
  const other = await context.newPage();
  await other.goto('/deckbuilder');
  await other.getByRole('combobox', { name: 'Hero' }).selectOption('wolverine');
  await expect(page.getByText(/Another tab changed your decks/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Play this deck' })).toHaveCount(0);
});

test('saved filters come back after a reload', async ({ page }) => {
  await open(page);
  await search(page).fill('t:ally c<=1');
  await page.getByText('Saved filters (0)').click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Cheap allies');
  await page.getByRole('button', { name: 'Save these filters' }).click();
  await expect(page.getByText('Saved "Cheap allies".')).toBeVisible();
  await page.reload();
  await page.getByText('Saved filters (1)').click();
  await page.getByRole('button', { name: 'Cheap allies', exact: true }).click();
  await expect(search(page)).toHaveValue('t:ally c<=1');
  await expect(chip(page, 'All cards')).toHaveAttribute('aria-pressed', 'true');
});

test('a test hand draws, replaces once and shows opening odds without changing the deck', async ({ page }) => {
  await page.goto('/deckbuilder');
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await page.getByRole('button', { name: 'Test hand' }).click();
  await page.getByRole('button', { name: 'Draw a hand' }).click();
  const hand = page.getByRole('list', { name: 'Hand' }).getByRole('button');
  await expect(hand).toHaveCount(5);
  await hand.first().click();
  await page.getByRole('button', { name: 'Replace 1 selected' }).click();
  await expect(hand).toHaveCount(5);
  await expect(page.getByText(/Replacement used\./)).toBeVisible();
  await page.getByRole('combobox', { name: 'Card or group' }).selectOption({ label: 'Backflip' });
  await expect(page.getByRole('status').filter({ hasText: /to draw at least one in the opening 5/ })).toContainText('hits 2');
  await expect(deckSize(page)).toHaveText('15 of 40-50 cards');
});

test('the deckbuilder has no accessibility violations', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await pool(page).locator('[data-row]').first().hover();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  await page.setViewportSize(MIDDLE);
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
});
