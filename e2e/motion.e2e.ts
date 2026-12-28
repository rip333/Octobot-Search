import { expect, test } from './support/test';

const COLLECTION = '/search?query=web';
const picture = (page: import('@playwright/test').Page) => page.locator('main li a[href^="/card/"] img').first();
const cardMotion = (page: import('@playwright/test').Page) =>
  picture(page).evaluate(image => getComputedStyle(image.parentElement!, '::after').animationName);
/** The plate over a picture: 'none' where there is none, otherwise whether it shows. */
const plate = (page: import('@playwright/test').Page) => picture(page).evaluate(image => {
  const { content, visibility } = getComputedStyle(image.parentElement!, '::after');
  return content === 'none' ? 'none' : visibility;
});

test('a picture stays covered until it has loaded, then a scan uncovers it', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/card-images/**', async route => { await held; await route.fallback(); });
  await page.goto(COLLECTION);
  await expect(picture(page)).toBeAttached();
  expect(await plate(page)).toBe('visible');
  expect(await cardMotion(page)).toBe('none');
  release();
  await expect.poll(() => cardMotion(page)).not.toBe('none');
  await expect.poll(() => plate(page)).toBe('hidden');
});

test('a card does not slip out from under a pointer at its edge', async ({ page }) => {
  await page.goto(COLLECTION);
  const card = page.locator('main li a[href^="/card/"]').first();
  await expect.poll(() => plate(page)).toBe('hidden');
  await card.evaluate(link => {
    link.addEventListener('mouseleave', () => { link.dataset.left = 'yes'; });
  });
  const { x, y, width, height } = (await card.boundingBox())!;
  for (let step = 0; step < 15; step += 1) {
    await page.mouse.move(x + width / 2 + (step % 2), y + height - 2);
    await page.waitForTimeout(30);
  }
  expect(await card.getAttribute('data-left')).toBeNull();
});

test('corners lock on to the card under the mouse, and only that one', async ({ page }) => {
  await page.goto(COLLECTION);
  const cards = page.locator('main li a[href^="/card/"]');
  const corners = (index: number) => cards.nth(index).locator('[data-orientation]').evaluate(frame => getComputedStyle(frame, '::after').opacity);
  await expect(picture(page)).toBeAttached();
  expect(await corners(0)).toBe('0');
  await cards.first().hover();
  await expect.poll(() => corners(0)).toBe('1');
  expect(await corners(1)).toBe('0');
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
  await expect(picture(page)).toBeAttached();
  expect(await plate(page)).toBe('none');
  expect(await cardMotion(page)).toBe('none');
  await page.getByRole('button', { name: 'Villain' }).click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
