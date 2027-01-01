import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config.js';


describe('next image config', () => {
  it('does not route images through the metered optimizer', () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
  });

  it('retains Merlin hosts and removes the old Cerebro origin', () => {
    const hosts = (nextConfig.images?.remotePatterns ?? []).map(
      (pattern: { hostname: string }) => pattern.hostname,
    );

    expect(hosts).not.toContain('cerebrodatastorage.blob.core.windows.net');
    expect(hosts).toContain('mc4db.merlindumesnil.net');
    expect(hosts).toContain('db.merlindumesnil.net');
  });
});

describe('next server bundling', () => {
  it('bundles page dependencies, so a lowercase drive letter cannot load React twice', () => {
    expect(nextConfig.bundlePagesRouterDependencies).toBe(true);
  });
});
