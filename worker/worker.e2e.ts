import { expect, test } from '@playwright/test';

// `/rip` needs no card data, so these never depend on Cerebro being awake.
test('the Worker serves a page with its fonts at the intended size', async ({ page }) => {
  expect((await page.goto('/rip'))!.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Rip Britton' })).toBeVisible();
  // The longest home page label has a 168px column. Without the font's size-adjust it is 195px wide.
  const width = await page.evaluate(async () => {
    const label = document.createElement('span');
    label.style.cssText = 'position:absolute;white-space:nowrap;font:700 17px var(--font-unbounded)';
    label.textContent = 'CLASSIFICATIONS';
    document.querySelector('main')!.append(label);
    await document.fonts.load(getComputedStyle(label).font, label.textContent);
    return label.getBoundingClientRect().width;
  });
  expect(width).toBeGreaterThan(150);
  expect(width).toBeLessThan(160);
});

test('the Worker refuses a crawler', async ({ request }) => {
  expect((await request.get('/rip', { headers: { 'User-Agent': 'GPTBot/1.2' } })).status()).toBe(403);
});
