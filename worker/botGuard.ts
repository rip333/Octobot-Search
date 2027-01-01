/**
 * Decides which requests are turned away before any page or image work runs.
 * A user agent can be faked, so the rate limits in `index.ts` catch the rest.
 */

/** AI crawlers, SEO crawlers and scripted clients. Lowercase, matched anywhere in the user agent. */
const BLOCKED_AGENTS = [
  // AI training and answer crawlers
  'gptbot', 'chatgpt-user', 'oai-searchbot', 'claudebot', 'claude-web', 'claude-user', 'claude-searchbot', 'anthropic-ai',
  'ccbot', 'perplexity', 'bytespider', 'amazonbot', 'meta-externalagent', 'meta-externalfetcher', 'facebookbot',
  'google-extended', 'googleother', 'applebot-extended', 'cohere-ai', 'diffbot', 'omgili', 'timpibot', 'youbot', 'ai2bot',
  'imagesiftbot', 'img2dataset', 'petalbot', 'mistralai', 'duckassistbot',
  // SEO and marketing crawlers
  'ahrefsbot', 'semrushbot', 'mj12bot', 'dotbot', 'dataforseobot', 'blexbot', 'barkrowler', 'serpstatbot', 'seokicks',
  'megaindex', 'zoominfobot', 'awariobot',
  // Scripts, site copiers and headless browsers
  'python-requests', 'python-urllib', 'python-httpx', 'aiohttp', 'scrapy', 'curl/', 'wget', 'libwww-perl', 'go-http-client',
  'java/', 'okhttp', 'apache-httpclient', 'node-fetch', 'undici', 'axios/', 'got (', 'httrack', 'webcopier', 'colly',
  'headlesschrome', 'phantomjs', 'puppeteer', 'playwright',
];

/** Search engines may list pages, but have no need to download the card art. */
const SEARCH_ENGINES = ['googlebot', 'bingbot', 'duckduckbot', 'applebot', 'yandex', 'baiduspider', 'slurp'];

export const IMAGE_PREFIX = '/api/card-images/';

export const isImagePath = (pathname: string): boolean => pathname.startsWith(IMAGE_PREFIX);

/** Why a request is refused, or `null` when it may continue. */
export function blockReason(pathname: string, headers: Headers): string | null {
  const agent = (headers.get('user-agent') ?? '').trim().toLowerCase();
  if (!agent) return 'no-agent';
  if (BLOCKED_AGENTS.some(token => agent.includes(token))) return 'blocked-agent';
  if (isImagePath(pathname)) {
    if (SEARCH_ENGINES.some(token => agent.includes(token))) return 'crawler-image';
    // Another website embedding card art. Older browsers omit the header and pass.
    if (headers.get('sec-fetch-site') === 'cross-site' && headers.get('sec-fetch-dest') === 'image') return 'hotlink';
  }
  return null;
}
