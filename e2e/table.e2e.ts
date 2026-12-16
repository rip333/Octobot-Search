import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { HERO_SET_ID } from './support/fixtures.mjs';
import { expect, test } from './support/test';

const COLLECTION = `/cards/si/${HERO_SET_ID}`;
const stack = (page: Page, name: RegExp | string) => page.locator('[data-stack]').and(page.getByLabel(name));
const handTab = (page: Page, name: RegExp) => page.getByRole('button', { name });

const addCards = async (page: Page, text: string) => {
  await page.locator('#add-cards').fill(text);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/^Added \d+ card/)).toBeVisible();
};
const middle = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const drag = async (page: Page, from: Locator, to: Locator) => {
  const start = await middle(from);
  const end = await middle(to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 20, start.y + 20, { steps: 3 });
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
};

test('a deck is built, exported, kept through a refresh, and played', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/deckbuilder');
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await page.getByRole('button', { name: 'Justice', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Name or trait' }).fill('nick fury');
  await page.locator('section', { has: page.getByRole('heading', { name: 'Cards', exact: true }) })
    .getByRole('button', { name: 'Add one Nick Fury', exact: true }).click();
  await expect(page.getByText('16 of 40-50 cards')).toBeVisible();

  await page.getByRole('button', { name: 'Copy deck' }).click();
  await expect(page.getByText(/then choose Spider-Man \(Peter Parker\)/)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1x Nick Fury');

  await page.reload();
  await expect(page.getByText('16 of 40-50 cards')).toBeVisible();

  await page.getByRole('link', { name: 'Play this deck here' }).click();
  await expect(stack(page, /^Hand 1 deck 16 cards, Face-down card$/)).toBeVisible();
  await expect(stack(page, 'Peter Parker')).toBeVisible();
  // The request has left the address, so a refresh does not add the deck twice.
  await expect(page).toHaveURL('/play');
  await page.reload();
  await expect(stack(page, /^Hand 1 deck/)).toHaveCount(1);
});

test('a filtered page sends exactly the cards it shows', async ({ page }) => {
  await page.goto(`${COLLECTION}?kind=Ally`);
  await page.getByRole('link', { name: 'Add to play area' }).click();
  await expect(page.getByText('Added 1 card.')).toBeVisible();
  await expect(stack(page, 'Plain Ally')).toHaveCount(1);
});

test('a first import is shown whole', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, COLLECTION);
  const surface = (await page.locator('[data-stack]').first().locator('xpath=ancestor::*[@data-surface]').boundingBox())!;
  for (const card of await page.locator('[data-stack]').all()) {
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(surface.y);
    expect(box.y + box.height).toBeLessThanOrEqual(surface.y + surface.height);
  }
});

test('cards move between the table, hands and piles, and undo returns them', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  await addCards(page, '/card/90002');

  await drag(page, stack(page, 'Web'), stack(page, 'Tangled Strand'));
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();

  // Shift takes only the top card, and the whole drag is one undo.
  await page.keyboard.down('Shift');
  await drag(page, stack(page, 'Web, 2 cards'), page.locator('[data-hand-drop]'));
  await page.keyboard.up('Shift');
  await expect(handTab(page, /^Hand 1 \(1\)$/)).toBeVisible();
  await expect(stack(page, 'Tangled Strand')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();
  await page.keyboard.press('Control+y');

  await page.getByRole('button', { name: 'Add a hand' }).click();
  await drag(page, page.locator('[data-hand-card]'), handTab(page, /^Hand 2/));
  await expect(handTab(page, /^Hand 2 \(1\)$/)).toBeVisible();
  await page.keyboard.press('Shift+2');
  await expect(handTab(page, /^Hand 2/)).toHaveAttribute('aria-pressed', 'true');

  await drag(page, page.locator('[data-hand-card]'), stack(page, 'Tangled Strand'));
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();
  await page.reload();
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();
  await expect(handTab(page, /^Hand 2/)).toHaveAttribute('aria-pressed', 'true');
});

test('a card can be played entirely from the keyboard', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  await stack(page, 'Tangled Strand').focus();
  await page.keyboard.press('f');
  await expect(stack(page, 'Face-down card')).toBeFocused();
  await page.keyboard.press('f');
  await page.keyboard.press('ArrowRight');
  await expect(stack(page, 'Tangled Strand')).toBeFocused();

  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Damage' }).press('Enter');
  await expect(page.getByRole('group', { name: 'Damage: 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Raise Damage' }).press('Enter');
  await expect(page.getByRole('group', { name: 'Damage: 2' })).toBeVisible();

  await stack(page, 'Tangled Strand').press('1');
  await expect(handTab(page, /^Hand 1 \(1\)$/)).toBeVisible();
});

test('an ambiguous or unknown decklist line is settled by the player', async ({ page }) => {
  await page.goto('/play');
  await page.locator('#add-cards').fill('3x Drop Kick\n1x Nick Fury\n1x Nobody');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/^Nobody: not found/)).toBeVisible();
  await page.getByLabel(/1x Nick Fury/).selectOption('01084');
  await page.getByRole('button', { name: 'Add these cards' }).click();
  await expect(page.getByText('Added 4 cards. Skipped 1 line.')).toBeVisible();
});

test('a link to another site is refused without contacting it', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', request => { if (new URL(request.url()).hostname.endsWith('example.com')) outside.push(request.url()); });
  await page.goto('/play?add=https://example.com/secret');
  await expect(page.locator('main').getByRole('alert')).toContainText('not an Octobot page');
  expect(outside).toEqual([]);
});

for (const path of ['/deckbuilder', '/play']) {
  test(`${path} is accessible and fits a narrow phone`, async ({ page }) => {
    await page.goto(path);
    if (path === '/play') {
      await addCards(page, COLLECTION);
      await page.getByRole('button', { name: 'Draw a card' }).click();
    } else {
      await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
    }
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}
