import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const nextConfig = require(path.join(process.cwd(), 'next.config.js'));

describe('security headers', () => {
  it('applies one conservative set to every route', async () => {
    const rules: Array<{ source: string; headers: Array<{ key: string; value: string }> }> = await nextConfig.headers();
    expect(rules.map(rule => rule.source)).toEqual(['/:path*']);

    const headers = Object.fromEntries(rules[0].headers.map(({ key, value }) => [key, value]));
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['X-Frame-Options']).toBe('DENY');
    // Only framing is restricted until every other source has been inventoried.
    expect(headers['Content-Security-Policy']).toBe("frame-ancestors 'none'");
    // Copying to the clipboard must stay allowed.
    expect(headers['Permissions-Policy']).not.toContain('clipboard');
  });
});
