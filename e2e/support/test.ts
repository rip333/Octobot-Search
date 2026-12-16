import { test as base, expect } from '@playwright/test';
import { respond } from './fixtures.mjs';

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Keeps the browser offline: fixtures answer Cerebro and card art, all else is blocked. */
export const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'cerebro-beta-bot.herokuapp.com') {
        return route.fulfill({ json: respond(url.href), headers: { 'access-control-allow-origin': '*' } });
      }
      if (url.pathname.startsWith('/api/card-images/')) {
        return route.fulfill({ body: ONE_PIXEL_PNG, contentType: 'image/png' });
      }
      return url.origin === baseURL ? route.continue() : route.abort();
    });
    await provide(page);
  },
});

export { expect };
