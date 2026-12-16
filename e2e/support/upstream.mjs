import { createServer } from 'node:http';
import { respond } from './fixtures.mjs';

createServer((request, response) => {
  const body = respond(request.url);
  response.writeHead(body === null ? 404 : 200, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}).listen(Number(process.env.E2E_UPSTREAM_PORT), '127.0.0.1');
