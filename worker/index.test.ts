// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const render = vi.hoisted(() => vi.fn());
vi.mock('cloudflare:workers', () => ({ WorkerEntrypoint: class { constructor(protected ctx: unknown, protected env: unknown) {} } }));
vi.mock('vinext/server/fetch-handler', () => ({ default: { fetch: render } }));
import gateway, { Pages as PagesEntry } from './index';

const limiter = (success = true) => ({ limit: vi.fn().mockResolvedValue({ success }) });
const CardImages = { fetch: vi.fn() };
const Pages = { fetch: vi.fn() };
const store = { put: vi.fn(), get: vi.fn() };
const ask = (path: string, init: RequestInit = {}, env = {}) => gateway.fetch(
  new Request(`https://site.test${path}`, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/143.0' }, ...init }),
  { PAGE_LIMIT: limiter(), IMAGE_LIMIT: limiter(), VERSION: { id: 'v1' }, VINEXT_KV_CACHE: store, ...env },
  { exports: { CardImages, Pages } },
);

beforeEach(() => {
  for (const mock of [render, CardImages.fetch, Pages.fetch]) mock.mockReset().mockResolvedValue(new Response('ok'));
});

describe('Worker gateway', () => {
  it('keys cached pages by version, path and query', async () => {
    await ask('/search?query=spider');
    expect(Pages.fetch).toHaveBeenCalledWith(expect.anything(), { cf: { cacheKey: 'v1/search?query=spider' } });
    expect(render).not.toHaveBeenCalled();
  });

  it.each(['www.octobot-search.com', 'octobot-search.example.workers.dev'])('redirects %s to the main address', async host => {
    const response = await gateway.fetch(new Request(`https://${host}/search?query=spider`),
      { PAGE_LIMIT: limiter(), IMAGE_LIMIT: limiter(), VERSION: { id: 'v1' }, VINEXT_KV_CACHE: store }, { exports: { CardImages, Pages } });
    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('https://octobot-search.com/search?query=spider');
  });

  it('renders directly when the cached page step fails', async () => {
    Pages.fetch.mockResolvedValue(new Response(null, { status: 500 }));
    expect(await (await ask('/cards/type/ally')).text()).toBe('ok');
    expect(render).toHaveBeenCalledOnce();
  });

  it('does not build a page again when the site itself failed', async () => {
    const entry = new (PagesEntry as unknown as new (ctx: unknown, env: unknown) => typeof Pages)({}, { VINEXT_KV_CACHE: store });
    Pages.fetch.mockImplementation(request => entry.fetch(request));
    render.mockResolvedValue(new Response('upstream down', { status: 500 }));
    expect((await ask('/card/01001A')).status).toBe(500);
    expect(render).toHaveBeenCalledOnce();
  });

  it.each([
    ['cache:pages:v2:build-1:/', 1],
    ['cache:pages:v2:build-1:/card/01001a', 0],
    ['cache:pages:v2:build-1:/cards/pack/core', 0],
    ['cache:__hash:0123abcd', 0],
  ])('saves only the homepage: %s', async (key, saves) => {
    store.put.mockReset().mockResolvedValue(undefined);
    render.mockImplementation(async (_request, env) => {
      await env.VINEXT_KV_CACHE.put(key, 'page', { expirationTtl: 60 });
      return new Response('ok');
    });
    await ask('/', { method: 'POST' });
    expect(store.put).toHaveBeenCalledTimes(saves);
    if (saves) expect(store.put).toHaveBeenCalledWith(key, 'page', { expirationTtl: 60 });
  });

  it('still serves the page when saving it fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    store.put.mockRejectedValue(new Error('KV put() limit exceeded for the day.'));
    store.get.mockResolvedValue('saved');
    render.mockImplementation(async (_request, env) => {
      await env.VINEXT_KV_CACHE.put('cache:pages:v2:build-1:/', 'page');
      return new Response(await env.VINEXT_KV_CACHE.get('key'));
    });
    expect(await (await ask('/search', { method: 'POST' })).text()).toBe('saved');
    expect(store.put).toHaveBeenCalled();
  });

  it('serves card art from its own cache', async () => {
    await ask('/api/card-images/v1/official/01001A.jpg');
    expect(CardImages.fetch).toHaveBeenCalledOnce();
    expect(Pages.fetch).not.toHaveBeenCalled();
  });

  it('never caches requests that are not GET', async () => {
    await ask('/search', { method: 'POST' });
    expect(render).toHaveBeenCalledOnce();
    expect(Pages.fetch).not.toHaveBeenCalled();
  });

  it('refuses bots and fast visitors before any cache or page work', async () => {
    expect((await ask('/', { headers: { 'User-Agent': 'GPTBot/1.0' } })).status).toBe(403);
    const limited = await ask('/', {}, { PAGE_LIMIT: limiter(false) });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('60');
    expect(Pages.fetch).not.toHaveBeenCalled();
  });
});
