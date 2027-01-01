import { IMAGE_ROUTE, imageKey, R2_IMAGE_ROOT } from '../src/api/cardImageSource';
import { hasCompleteImageStructure } from '../src/api/cardImageStructure';

const LIMIT_BYTES = 2 * 1024 * 1024;
const DEADLINE_MS = 5000;
const TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
};

const empty = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

/** Downloads and checks one image. Only a complete image may be cached for 30 days. */
async function download(key: string): Promise<Response> {
  const upstream = await fetch(`${R2_IMAGE_ROOT}${key}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(DEADLINE_MS),
    headers: { Accept: 'image/jpeg,image/png,image/webp,image/gif' },
  });
  if (upstream.status === 404) {
    return empty(404, { 'Cache-Control': 'public, max-age=0', 'CDN-Cache-Control': 'public, s-maxage=60' });
  }
  const type = (upstream.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (upstream.status !== 200 || type !== TYPES[key.split('.').pop()!]
    || Number(upstream.headers.get('content-length')) > LIMIT_BYTES) return empty(503);

  const bytes = await upstream.arrayBuffer();
  if (bytes.byteLength > LIMIT_BYTES || !hasCompleteImageStructure(Buffer.from(bytes), type)) return empty(503);
  return new Response(bytes, {
    headers: {
      'Cache-Control': 'public, max-age=604800',
      'CDN-Cache-Control': 'public, s-maxage=2592000',
      'Content-Type': type,
      'Content-Length': String(bytes.byteLength),
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * The Worker's version of `pages/api/card-images`, with the same rules and headers. It skips the
 * page framework, which alone used more than the free plan's 10 ms of processing per image.
 */
export async function serveCardImage(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return empty(405, { Allow: 'GET, HEAD' });
  const { pathname, search } = new URL(request.url);
  const [origin, ...filename] = pathname.slice(IMAGE_ROUTE.length).split('/');
  const key = pathname.startsWith(IMAGE_ROUTE) ? imageKey(origin, filename) : null;
  if (!key || search || request.headers.has('authorization') || request.headers.has('range')) return empty(400);

  const response = await download(key).catch(() => empty(503));
  return request.method === 'HEAD' ? new Response(null, response) : response;
}
