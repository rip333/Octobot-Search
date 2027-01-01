import { WorkerEntrypoint } from 'cloudflare:workers';
import site from 'vinext/server/fetch-handler';
import { blockReason, isImagePath } from './botGuard';
import { serveCardImage } from './cardImage';

interface RateLimit { limit(options: { key: string }): Promise<{ success: boolean }> }
interface PageStore { put(key: string, ...args: unknown[]): Promise<void> }
interface Env { PAGE_LIMIT: RateLimit; IMAGE_LIMIT: RateLimit; VERSION: { id: string }; VINEXT_KV_CACHE: PageStore }
interface Cached { fetch(request: Request, init?: { cf: { cacheKey: string } }): Promise<Response> }
interface Context { exports: { CardImages: Cached; Pages: Cached } }

// The handler's own types need Cloudflare's globals, which clash with the DOM's.
const renderSite = site.fetch as unknown as (request: Request, env: unknown, ctx: unknown) => Promise<Response>;

/** vinext's key for the saved homepage: cache:pages:v2:<build>:/ */
const HOMEPAGE_KEY = /^cache:pages:v2:[^/]*:\/$/;

/**
 * The free plan saves 1,000 pages a day, and one crawl of the card and collection pages can use that up.
 * So only the homepage is saved; the `Pages` cache holds the rest. A failed save must not fail the page.
 */
const homepageStore = (store: PageStore): PageStore => new Proxy(store, {
  get(target, name) {
    if (name === 'put') {
      return async (key: string, ...args: unknown[]) => {
        if (!HOMEPAGE_KEY.test(key)) return;
        await target.put(key, ...args).catch(error => console.warn('[page store] save failed:', String(error)));
      };
    }
    const value = Reflect.get(target, name);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

const render = (request: Request, env: Env, ctx: unknown) =>
  renderSite(request, { ...env, VINEXT_KV_CACHE: homepageStore(env.VINEXT_KV_CACHE) }, ctx);

/** Marks an error page made by the site, so the gateway does not build it a second time. */
const SITE_ERROR = 'X-Site-Error';

const refuse = (status: number, reason: string, headers: Record<string, string> = {}) =>
  new Response(status === 429 ? 'Too many requests. Try again in a minute.' : 'Automated access is not allowed.', {
    status,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'X-Blocked': reason, ...headers },
  });

/**
 * Card art behind Cloudflare's Worker cache (see `exports` in wrangler.jsonc). The cache is
 * shared between deployments, so publishing a new version never downloads the art again.
 */
export class CardImages extends WorkerEntrypoint {
  fetch(request: Request): Promise<Response> {
    return serveCardImage(request);
  }
}

/**
 * Pages behind the same cache. Only responses whose Cache-Control allows it are stored, so
 * collection and card pages are, and not-found pages are not.
 */
export class Pages extends WorkerEntrypoint {
  async fetch(request: Request): Promise<Response> {
    const page = await render(request, this.env as Env, this.ctx);
    if (page.status !== 500) return page;
    const marked = new Response(page.body, page);
    marked.headers.set(SITE_ERROR, '1');
    return marked;
  }
}

const SITE = 'octobot-search.com';

/** Runs on every request, uncached: refuse bots, limit each address, then serve. */
const gateway = {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const { hostname, pathname, search } = new URL(request.url);
    if (hostname === `www.${SITE}` || hostname.endsWith('.workers.dev')) {
      return Response.redirect(`https://${SITE}${pathname}${search}`, 301);
    }
    const reason = blockReason(pathname, request.headers);
    if (reason) return refuse(403, reason);

    const image = isImagePath(pathname);
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const { success } = await (image ? env.IMAGE_LIMIT : env.PAGE_LIMIT).limit({ key });
    if (!success) return refuse(429, 'rate-limit', { 'Retry-After': '60' });

    if (image) return ctx.exports.CardImages.fetch(request);
    if (request.method !== 'GET') return render(request, env, ctx);
    // A page names the script files of its own version, so it must not outlive that version.
    const page = await ctx.exports.Pages.fetch(request, { cf: { cacheKey: `${env.VERSION.id}${pathname}${search}` } });
    // Cloudflare's cache step itself failed twice just after a deployment; render directly instead.
    return page.status === 500 && !page.headers.has(SITE_ERROR) ? render(request, env, ctx) : page;
  },
};

export default gateway;
