import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';

const pool = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Cards', exact: true }) });
const row = (page: Page, name: string) => pool(page).getByRole('listitem')
  .filter({ has: page.getByRole('button', { name: `Add one ${name}`, exact: true }) }).first();
const image = (page: Page) => page.locator('[data-hover-card]');
const chip = (page: Page, name: string) => pool(page).getByRole('button', { name, exact: true });
const open = async (page: Page) => {
  await page.goto('/deckbuilder');
  for (const aspect of ['Aggression', 'Justice', 'Leadership', 'Protection', "'Pool", 'Basic']) {
    await chip(page, `Show ${aspect} cards`).click();
  }
};

test('the mouse over a row shows that card without covering its name or buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await pool(page).getByRole('searchbox', { name: 'Name, trait or card text' }).fill('nick fury');
  const nick = row(page, 'Nick Fury');
  await nick.hover();
  await expect(image(page)).toBeInViewport({ ratio: 1 });

  const picture = (await image(page).boundingBox())!;
  const name = (await nick.getByText('Nick Fury', { exact: true }).boundingBox())!;
  const remove = (await nick.getByRole('button', { name: 'Remove one Nick Fury' }).boundingBox())!;
  expect(picture.x).toBeGreaterThanOrEqual(name.x + 60);
  expect(picture.x + picture.width).toBeLessThanOrEqual(remove.x);

  await nick.getByRole('button', { name: 'Add one Nick Fury' }).click();
  await expect(image(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(image(page)).toHaveCount(0);

  await nick.hover({ position: { x: 5, y: 5 } });
  await page.mouse.move(5, 5);
  await expect(image(page)).toHaveCount(0);
});

test('the image goes when a filter removes the row under the mouse', async ({ page }) => {
  await open(page);
  await pool(page).getByRole('searchbox', { name: 'Name, trait or card text' }).fill('nick fury');
  await row(page, 'Nick Fury').hover();
  await expect(image(page)).toBeVisible();
  await pool(page).getByRole('searchbox', { name: 'Name, trait or card text' }).fill('drop kick');
  await expect(row(page, 'Drop Kick')).toBeVisible();
  await expect(page.locator('[data-hover-card="01084"]')).toHaveCount(0);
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
  await pool(page).getByRole('searchbox', { name: 'Name, trait or card text' }).fill('damage');
  await narrows();
  await pool(page).getByRole('searchbox', { name: 'Name, trait or card text' }).fill('damage attack');
  await narrows();
  await chip(page, 'Cost 2').click();
  await narrows();
  await chip(page, 'Physical').click();
  await narrows();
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

test('the deck is copied for MarvelCDB with its hero and packs', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/deckbuilder');
  const copy = page.getByRole('button', { name: 'Copy for MarvelCDB' });
  await expect(copy).toBeDisabled();
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await copy.click();
  await expect(page.getByText(/paste it on the import page/)).toBeVisible();
  const text = (await page.evaluate(() => navigator.clipboard.readText())).split(/\r?\n/);
  expect(text[0]).toBe('Spider-Man (Core Set)');
  expect(text).toContain('2x Backflip (Core Set)');
});

test('the mouseover image has no empty edge beside the card', async ({ page }) => {
  await open(page);
  await pool(page).getByRole('listitem').first().hover();
  const { width, height } = (await image(page).boundingBox())!;
  expect(width / height).toBeCloseTo(710 / 1030, 2);
});

test('a tap never leaves a card image behind, and the filters fit a phone', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.route('**/api/card-images/**', route => route.abort());
  await open(page);
  await pool(page).getByRole('searchbox', { name: 'Name, trait or card text' }).fill('nick fury');
  await row(page, 'Nick Fury').getByRole('button', { name: 'Add one Nick Fury' }).tap();
  await expect(page.getByRole('button', { name: 'Deck (1)' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(image(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await context.close();
});

test('the deckbuilder has no accessibility violations', async ({ page }) => {
  await open(page);
  await row(page, 'Nick Fury').or(pool(page).getByRole('listitem').first()).first().hover();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
});
