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

for (const [path, still, moving] of [
  ['/', 'villain-logo.webp', 'villain-logo-animated.webp'],
  ['/encounter', 'villain-wordmark.webp', 'villain-wordmark-animated.webp'],
] as const) {
  test(`${still} moves under the mouse or the keyboard, only in Villain style and only where motion is welcome`, async ({ page }) => {
    const fetched: string[] = [];
    page.on('request', request => { if (request.url().includes('-animated')) fetched.push(request.url()); });
    await page.goto(path);
    const link = page.getByRole('link', { name: 'Octobot Search home' });
    const picture = link.locator('img');
    const style = (name: string) => page.getByRole('button', { name, exact: true }).click();
    const drawnOver = () => link.evaluate(element => {
      const { content, backgroundImage, animationName, width, height } = getComputedStyle(element, '::after');
      return content === 'none' ? null : { backgroundImage, animationName, shape: parseFloat(width) / parseFloat(height) };
    });

    await style('Hero');
    await link.hover();
    expect(await drawnOver()).toBeNull();

    await style('Villain');
    await page.mouse.move(0, 0);
    expect(await picture.evaluate(image => getComputedStyle(image).content)).toContain(still);
    expect(await drawnOver()).toBeNull();
    expect(fetched).toEqual([]);

    await link.hover();
    const over = (await drawnOver())!;
    expect(over.backgroundImage).toContain(moving);
    expect(over.animationName).not.toBe('none');
    // The same shape as the still picture under it, so nothing jumps.
    expect(over.shape).toBeCloseTo(await picture.evaluate(async element => {
      const image = new Image();
      image.src = getComputedStyle(element).content.match(/url\("(.+?)"\)/)![1];
      await image.decode();
      return image.width / image.height;
    }), 1);
    await expect.poll(() => fetched.length).toBeGreaterThan(0);

    await page.mouse.move(0, 0);
    expect(await drawnOver()).toBeNull();
    for (let press = 0; press < 40 && !await link.evaluate(element => element === document.activeElement); press += 1) await page.keyboard.press('Tab');
    expect(await drawnOver()).not.toBeNull();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await link.hover();
    expect(await drawnOver()).toBeNull();
  });
}

test('nothing moves where motion is unwelcome, in either style', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(COLLECTION);
  await expect(picture(page)).toBeAttached();
  expect(await plate(page)).toBe('none');
  expect(await cardMotion(page)).toBe('none');
  await page.getByRole('button', { name: 'Villain' }).click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
