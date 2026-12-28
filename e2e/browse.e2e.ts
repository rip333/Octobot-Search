import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { HERO_SET_ID } from './support/fixtures.mjs';
import { expect, test } from './support/test';

const COLLECTION = `/cards/si/${HERO_SET_ID}`;
const PAGES = [
  { name: 'home', path: '/' },
  { name: 'collection', path: COLLECTION },
  { name: 'search', path: '/search?query=web' },
  { name: 'card', path: '/card/90001' },
  { name: 'encounter builder', path: '/encounter?sets=00000000-0000-4000-8000-000000000002' },
];
const cardLinks = (page: Page) => page.locator('main li a[href^="/card/"]');
const cardNames = (page: Page) => cardLinks(page).evaluateAll(links => links.map(link => link.getAttribute('aria-label')));
const settled = async (page: Page) => {
  await page.locator('main').waitFor();
  if (page.url().includes('/search')) await expect(cardLinks(page)).toHaveCount(4);
};

test('classification and type links open their collections', async ({ page }) => {
  for (const [label, path] of [['Justice', '/cards/cl/Justice'], ['Ally', '/cards/type/ally']]) {
    await page.goto('/');
    await page.locator('main').getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(cardLinks(page)).toHaveCount(4);
  }
});

test('filters and sort live in the URL through reload, back, and forward', async ({ page }) => {
  await page.goto(COLLECTION);
  await expect(cardLinks(page)).toHaveCount(4);

  await page.getByLabel('Sort:').selectOption('cost');
  await expect(page).toHaveURL(`${COLLECTION}?sort=cost`);
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('button', { name: 'Ally', exact: true }).click();
  await expect(page).toHaveURL(`${COLLECTION}?sort=cost&kind=Ally`);
  await expect(cardLinks(page)).toHaveCount(1);

  await page.reload();
  await expect(cardLinks(page)).toHaveCount(1);

  await page.goBack();
  await expect(cardLinks(page)).toHaveCount(4);
  expect((await cardNames(page))[0]).toBe('Tangled Strand');
  await page.goBack();
  await expect(page).toHaveURL(COLLECTION);
  await page.goForward();
  await expect(page.getByLabel('Sort:')).toHaveValue('cost');
});

test('search ranks the exact name first and explains a rules match', async ({ page }) => {
  await page.goto('/search?query=web');
  await settled(page);
  expect((await cardNames(page))[0]).toBe('Web');
  await expect(page.getByText(/Rules: ….*web counter here\./)).toBeVisible();
});

test('pages and API responses carry the baseline security headers', async ({ request }) => {
  // The image route rejects this name before any upstream read.
  for (const path of ['/', '/search', '/api/card-images/v1/official/bad.txt']) {
    const headers = (await request.get(path)).headers();
    expect(headers, path).toMatchObject({
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'content-security-policy': "frame-ancestors 'none'",
      'x-frame-options': 'DENY',
    });
    expect(headers['permissions-policy'], path).toContain('camera=()');
  }
});

for (const width of [320, 375]) {
  for (const { name, path } of PAGES) {
    test(`${name} does not scroll sideways at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(path);
      await settled(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}

test('every control reached by keyboard shows focus', async ({ page }) => {
  await page.goto(COLLECTION);
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  for (let press = 0; press < 20; press += 1) {
    await page.keyboard.press('Tab');
    const focus = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      const style = getComputedStyle(element);
      return {
        label: element.getAttribute('aria-label') ?? element.textContent?.trim() ?? element.tagName,
        inPage: Boolean(element.closest('#__next')),
        outlined: style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 1,
      };
    });
    if (focus.inPage) expect(focus.outlined, `"${focus.label}" shows no focus outline`).toBe(true);
  }
});

for (const { name, path } of PAGES) {
  test(`${name} has no serious accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await settled(page);
    // A card still fading in has not reached its own colors.
    await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)));
    const { violations } = await new AxeBuilder({ page }).include('#__next').analyze();
    const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical');
    expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(' | ')}`)).toEqual([]);
  });
}
