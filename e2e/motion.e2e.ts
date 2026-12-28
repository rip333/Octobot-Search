import { expect, test } from '@playwright/test';

const COLLECTION = '/search?query=web';
const cardMotion = (page: import('@playwright/test').Page) =>
  page.locator('main li:has(a[href^="/card/"])').first().evaluate(card => getComputedStyle(card).animationName);

test('cards rise into a result page', async ({ page }) => {
  await page.goto(COLLECTION);
  expect(await cardMotion(page)).not.toBe('none');
});

test('the Villain logo moves only where motion is welcome', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Villain' }).click();
  const logo = () => page.getByRole('link', { name: 'Octobot Search home' }).locator('img').evaluate(image => getComputedStyle(image).content);
  expect(await logo()).toContain('villain-logo-animated.webp');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await logo()).toContain('villain-logo.webp');
});

test('nothing moves where motion is unwelcome, in either style', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(COLLECTION);
  expect(await cardMotion(page)).toBe('none');
  await page.getByRole('button', { name: 'Villain' }).click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
