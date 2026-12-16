import AxeBuilder from '@axe-core/playwright';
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
  await page.getByRole('link', { name: 'Hero Sets' }).click();
  await expect(page).toHaveURL('/#browse-hero-set');
});

test('opened cards are listed on the home page until cleared', async ({ page }) => {
  await page.goto('/card/90001');
  await expect(page.getByRole('link', { name: 'Pack: Core Set' })).toBeVisible();
  await page.goto('/card/90003');
  await expect(page.getByRole('heading', { level: 1, name: 'Plain Ally' })).toBeVisible();
  await page.goto('/');
  const recent = page.getByRole('region', { name: 'Recently viewed' });
  await expect(recent.getByRole('link')).toHaveText(['Plain Ally', 'Tangled Strand']);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
  await recent.getByRole('button', { name: /Clear/ }).click();
  await expect(recent).toHaveCount(0);
});

test('the home page does not fetch collections nobody asked for', async ({ page }) => {
  const prefetched: string[] = [];
  page.on('request', request => { if (/\/_next\/data\/.*\/cards\//.test(request.url())) prefetched.push(request.url()); });
  await page.goto('/');
  await page.locator('footer').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1000);
  expect(prefetched).toEqual([]);
});
