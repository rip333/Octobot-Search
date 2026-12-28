import AxeBuilder from '@axe-core/playwright';
import type { Locator } from '@playwright/test';
import { HERO_SET_ID, sets } from './support/fixtures.mjs';
import { expect, test } from './support/test';

const heroSets = sets.filter(({ Type }) => Type === 'Hero Set').length;

test('a set is found by typing, then names itself and its neighbors', async ({ page }) => {
  await page.goto('/');
  const browse = page.locator('main');
  await page.getByRole('searchbox', { name: 'Find a set or pack' }).fill('COLLECTION name number 1');
  await expect(page.getByText('3 matches')).toBeVisible();
  await expect(browse.getByRole('heading', { name: 'Packs' })).toHaveCount(0);

  await browse.getByRole('link', { name: 'A Very Long Collection Name Number 1', exact: true }).click();
  await expect(page).toHaveURL(`/cards/si/${HERO_SET_ID}`);
  await expect(page.getByRole('heading', { level: 1, name: 'A Very Long Collection Name Number 1' })).toBeVisible();
  await expect(page.getByText(`1 of ${heroSets}`)).toBeVisible();

  // A direct visit has no homepage lists in memory and still finds the name.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'A Very Long Collection Name Number 1' })).toBeVisible();
  await page.getByRole('link', { name: /^Next: / }).click();
  await expect(page.getByText(`2 of ${heroSets}`)).toBeVisible();
});

test('a collection shows four cards across, under its neighbors and then its name', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/cards/si/${HERO_SET_ID}`);
  const top = async (locator: Locator) => (await locator.boundingBox())!.y;
  const cards = page.locator('main li:has(a[href^="/card/"])');
  await expect(cards).toHaveCount(4);
  const next = page.getByRole('link', { name: /^Next: / });
  await expect(next).toContainText('Next: ');
  const title = page.getByRole('heading', { level: 1 });
  expect(await top(next)).toBeLessThan(await top(title));
  expect(await top(title)).toBeLessThan(await top(cards.first()));
  // Four of these and three 24px gaps fill the page's 1143px.
  const width = await cards.locator('img').first().evaluate(image => Math.min(image.clientWidth, image.clientHeight));
  expect(Math.abs(width - 267)).toBeLessThanOrEqual(1);
});

test('the jump links are there for screen readers and show only under the keyboard', async ({ page }) => {
  await page.goto('/');
  const jump = page.getByRole('navigation', { name: 'Jump to group' });
  const shown = () => jump.evaluate(nav => getComputedStyle(nav).clipPath === 'none');
  expect(await shown()).toBe(false);
  await jump.getByRole('link', { name: 'Packs' }).focus();
  expect(await shown()).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Packs' })).toBeInViewport();
  expect(await shown()).toBe(false);
});

test('a set still opens when the request for its data never ends', async ({ page }) => {
  await page.goto('/');
  await page.route('**/_next/data/**/cards/**', () => {});
  await page.locator('main').getByRole('link', { name: 'A Very Long Collection Name Number 1', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'A Very Long Collection Name Number 1' })).toBeVisible();
  await expect(page).toHaveURL(`/cards/si/${HERO_SET_ID}`);
});

test('the home page has no accessibility violations, and does not list recently viewed cards', async ({ page }) => {
  await page.goto('/card/90001');
  await expect(page.getByRole('link', { name: 'Core Set', exact: true })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hero Set' })).toBeVisible();
  await expect(page.getByText('Recently viewed')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
});

test('the home page does not fetch collections nobody asked for', async ({ page }) => {
  const prefetched: string[] = [];
  page.on('request', request => { if (/\/_next\/data\/.*\/cards\//.test(request.url())) prefetched.push(request.url()); });
  await page.goto('/');
  await page.locator('footer').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1000);
  expect(prefetched).toEqual([]);
});
