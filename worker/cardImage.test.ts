// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { images } from '../src/api/__fixtures__/cardImages';
import { serveCardImage } from './cardImage';

const PATH = '/api/card-images/v1/official/00001.jpg';
const upstream = vi.fn<typeof fetch>();
const ask = (path = PATH, init?: RequestInit) => serveCardImage(new Request(`https://site.test${path}`, init));
const jpeg = (body: Uint8Array = images.jpeg.body, headers = {}) =>
  new Response(new Uint8Array(body), { headers: { 'Content-Type': 'image/jpeg', ...headers } });

beforeEach(() => { upstream.mockReset(); vi.stubGlobal('fetch', upstream); });
afterEach(() => vi.unstubAllGlobals());

describe('Worker card images', () => {
  it('returns the identical bytes with long cache headers', async () => {
    upstream.mockResolvedValue(jpeg());
    const response = await ask();
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer()).equals(Buffer.from(images.jpeg.body))).toBe(true);
    expect(response.headers.get('CDN-Cache-Control')).toBe('public, s-maxage=2592000');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=604800');
    expect(String(upstream.mock.calls[0][0])).toMatch(/\/cerebro-cards\/official\/00001\.jpg$/);
  });

  it('accepts creator-scoped unofficial art', async () => {
    upstream.mockResolvedValue(jpeg());
    expect((await ask('/api/card-images/v1/unofficial/237660307835715585/01001B.jpg')).status).toBe(200);
  });

  it('answers HEAD without a body', async () => {
    upstream.mockResolvedValue(jpeg());
    const response = await ask(PATH, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Length')).toBe(String(images.jpeg.body.length));
    expect(await response.text()).toBe('');
  });

  it.each([
    [`${PATH}?x=1`, {}], ['/api/card-images/v1/other/00001.jpg', {}], ['/api/card-images/v1/official/%30.jpg', {}],
    ['/api/card-images/v1/official/a/00001.jpg', {}], ['/elsewhere/official/00001.jpg', {}],
    [PATH, { method: 'POST' }], [PATH, { headers: { Range: 'bytes=0-1' } }], [PATH, { headers: { Authorization: 'Bearer fake' } }],
  ])('rejects %s %o before downloading', async (path, init) => {
    const response = await ask(path, init);
    expect([400, 405]).toContain(response.status);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('caches a missing image for one minute only', async () => {
    upstream.mockResolvedValue(new Response(null, { status: 404 }));
    const response = await ask();
    expect(response.status).toBe(404);
    expect(response.headers.get('CDN-Cache-Control')).toBe('public, s-maxage=60');
  });

  it.each([
    ['a cut-off image', () => jpeg(images.jpeg.body.subarray(0, images.jpeg.body.length - 2))],
    ['the wrong type', () => jpeg(images.jpeg.body, { 'Content-Type': 'text/html' })],
    ['an oversized image', () => jpeg(images.jpeg.body, { 'Content-Length': '3000000' })],
    ['a redirect', () => new Response(null, { status: 302, headers: { Location: 'https://evil.test' } })],
    ['an upstream error', () => new Response(null, { status: 500 })],
  ])('never caches %s', async (_name, reply) => {
    upstream.mockResolvedValue(reply());
    const response = await ask();
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.has('CDN-Cache-Control')).toBe(false);
  });

  it('answers 503 when the download fails', async () => {
    upstream.mockRejectedValue(new Error('timeout'));
    expect((await ask()).status).toBe(503);
  });
});
