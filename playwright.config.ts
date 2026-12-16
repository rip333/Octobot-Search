import { defineConfig } from '@playwright/test';

const PORT = 3217;
const UPSTREAM_PORT = 3218;

/**
 * Browser-only gaps jsdom cannot cover. Uses the installed Chrome, so nothing
 * extra is downloaded. Behavior that needs no layout belongs in Vitest.
 *
 * Runs a production build, because the development server adds its own overlay
 * to the page. That build holds fixture data: run `npm run build` again before
 * using `npm start` for anything else.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  forbidOnly: Boolean(process.env.CI),
  timeout: 30_000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node e2e/support/upstream.mjs',
      port: UPSTREAM_PORT,
      env: { E2E_UPSTREAM_PORT: String(UPSTREAM_PORT) },
    },
    {
      command: `npx next build && npx next start --port ${PORT}`,
      url: `http://localhost:${PORT}/rip`,
      timeout: 240_000,
      env: {
        E2E_UPSTREAM_PORT: String(UPSTREAM_PORT),
        NEXT_TELEMETRY_DISABLED: '1',
        NODE_OPTIONS: '--require ./e2e/support/redirect-upstream.cjs',
      },
    },
  ],
});
