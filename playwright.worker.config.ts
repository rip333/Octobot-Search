import { defineConfig } from '@playwright/test';

const PORT = 3219;

/** Opens the built Worker in Cloudflare's local runtime. Run `npm run build:vinext` first. */
export default defineConfig({
  testDir: './worker',
  testMatch: '**/*.e2e.ts',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: 'chrome',
    // The bot guard refuses Playwright's own "HeadlessChrome".
    userAgent: 'Mozilla/5.0 (X11; Linux x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  },
  webServer: {
    command: `npx wrangler dev --ip 127.0.0.1 --port ${PORT}`,
    port: PORT,
    timeout: 120_000,
  },
});
