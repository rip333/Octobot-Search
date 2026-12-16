/**
 * Preloaded into the Next server for browser tests only. Cerebro requests go to
 * the local fixture server and every other outside request fails, so a test can
 * never pass or fail because of a live service. That includes Next's own lookup
 * of security advisories, which otherwise interrupts some builds. Ordinary
 * builds still run it, and CI runs `npm audit`.
 */
const http = require('node:http');
const https = require('node:https');

const CEREBRO_HOST = 'cerebro-beta-bot.herokuapp.com';

https.request = (options, callback) => {
  const host = options.hostname ?? options.host;
  if (host !== CEREBRO_HOST) throw new Error(`Browser tests may not contact ${host}.`);
  return http.request({
    method: options.method,
    path: options.path,
    hostname: '127.0.0.1',
    port: Number(process.env.E2E_UPSTREAM_PORT),
  }, callback);
};

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const { hostname } = new URL(input instanceof Request ? input.url : input);
  if (!localHosts.has(hostname)) throw new Error(`Browser tests may not contact ${hostname}.`);
  return originalFetch(input, init);
};
