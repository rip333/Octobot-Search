import { describe, expect, it } from 'vitest';
import { blockReason } from './botGuard';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1';
const ART = '/api/card-images/v1/official/01001A.jpg';
const check = (path: string, agent?: string, extra: Record<string, string> = {}) =>
  blockReason(path, new Headers({ ...(agent === undefined ? {} : { 'user-agent': agent }), ...extra }));

describe('bot guard', () => {
  it.each([CHROME, IPHONE])('lets browsers load pages and art', agent => {
    expect(check('/', agent)).toBeNull();
    expect(check(ART, agent, { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'image' })).toBeNull();
  });

  it.each([
    'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)',
    'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
    'python-requests/2.32.3', 'Scrapy/2.12', 'curl/8.9.1', 'Wget/1.24',
    CHROME.replace('Chrome/', 'HeadlessChrome/'),
  ])('refuses %s', agent => {
    expect(check('/', agent)).toBe('blocked-agent');
    expect(check(ART, agent)).toBe('blocked-agent');
  });

  it('refuses a missing or blank user agent', () => {
    expect(check('/')).toBe('no-agent');
    expect(check('/', '  ')).toBe('no-agent');
  });

  it('lets search engines list pages but not download art', () => {
    const google = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
    expect(check('/card/01001A', google)).toBeNull();
    expect(check(ART, google)).toBe('crawler-image');
  });

  it('keeps Discord link previews working', () => {
    expect(check('/deckbuilder', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)')).toBeNull();
  });

  it('refuses art embedded on another website, but not a link opened from one', () => {
    expect(check(ART, CHROME, { 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'image' })).toBe('hotlink');
    expect(check(ART, CHROME, { 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'document' })).toBeNull();
  });
});
