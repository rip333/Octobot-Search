// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const render = vi.hoisted(() => vi.fn());
vi.mock('cloudflare:workers', () => ({ WorkerEntrypoint: class {} }));
vi.mock('vinext/server/fetch-handler', () => ({ default: { fetch: render } }));
import gateway from './index';

const limiter = (success = true) => ({ limit: vi.fn().mockResolvedValue({ success }) });
const CardImages = { fetch: vi.fn() };
const Pages = { fetch: vi.fn() };
const ask = (path: string, init: RequestInit = {}, env = {}) => gateway.fetch(
  new Request(`https://site.test${path}`, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/143.0' }, ...init }),
  { PAGE_LIMIT: limiter(), IMAGE_LIMIT: limiter(), VERSION: { id: 'v1' }, ...env },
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
      { PAGE_LIMIT: limiter(), IMAGE_LIMIT: limiter(), VERSION: { id: 'v1' } }, { exports: { CardImages, Pages } });
    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('https://octobot-search.com/search?query=spider');
  });

  it('renders directly when the cached page step fails', async () => {
    Pages.fetch.mockResolvedValue(new Response(null, { status: 500 }));
    expect(await (await ask('/cards/type/ally')).text()).toBe('ok');
    expect(render).toHaveBeenCalledOnce();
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
