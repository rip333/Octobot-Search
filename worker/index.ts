import { WorkerEntrypoint } from 'cloudflare:workers';
import site from 'vinext/server/fetch-handler';
import { blockReason, isImagePath } from './botGuard';
import { serveCardImage } from './cardImage';

interface RateLimit { limit(options: { key: string }): Promise<{ success: boolean }> }
interface Env { PAGE_LIMIT: RateLimit; IMAGE_LIMIT: RateLimit; VERSION: { id: string } }
interface Cached { fetch(request: Request, init?: { cf: { cacheKey: string } }): Promise<Response> }
interface Context { exports: { CardImages: Cached; Pages: Cached } }

// The handler's own types need Cloudflare's globals, which clash with the DOM's.
const render = site.fetch as unknown as (request: Request, env: unknown, ctx: unknown) => Promise<Response>;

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
  fetch(request: Request): Promise<Response> {
    return render(request, this.env, this.ctx);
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
    return page.status === 500 ? render(request, env, ctx) : page;
  },
};

export default gateway;
