import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMerlinCards } from '@/api/merlin';
import handler from '@/pages/api/browse/merlin/[pack]';

vi.mock('@/api/merlin', async original => ({ ...await original<typeof import('@/api/merlin')>(), fetchMerlinCards: vi.fn() }));
const fetchCards = vi.mocked(fetchMerlinCards);

const call = async (pack: string, method = 'GET') => {
  const headers: Record<string, string> = {};
  const response = { statusCode: 0, body: undefined as unknown };
  const res = {
    setHeader: (name: string, value: string) => { headers[name] = value; },
    status(code: number) { response.statusCode = code; return this; },
    json(body: unknown) { response.body = body; return this; },
  };
  await handler({ method, query: { pack } } as unknown as NextApiRequest, res as unknown as NextApiResponse);
  return { ...response, headers };
};
const merlinCard = (code: string, quantity: number | null) =>
  ({ code, name: code, type_name: 'Event', faction_name: 'Hero', status: 'Fanmade', pack_code: 'mine', quantity });

describe('community set route', () => {
  beforeEach(() => fetchCards.mockReset());

  it('returns cards with believable copy counts', async () => {
    fetchCards.mockResolvedValue({ status: 'success', data: [merlinCard('a', 3), merlinCard('b', 1), merlinCard('c', null), merlinCard('d', 9999)] });
    const { statusCode, body, headers } = await call('mine');
    expect(statusCode).toBe(200);
    expect(body).toMatchObject({ copies: { a: 3 } });
    expect((body as { cards: unknown[] }).cards).toHaveLength(4);
    expect(headers['Cache-Control']).toContain('s-maxage=3600');
  });

  it('rejects a malformed set or method before any upstream request', async () => {
    expect((await call('../secrets')).statusCode).toBe(404);
    expect((await call('mine', 'POST')).statusCode).toBe(405);
    expect(fetchCards).not.toHaveBeenCalled();
  });

  it('never caches a failure', async () => {
    fetchCards.mockResolvedValue({ status: 'unavailable', reason: 'down' });
    const { statusCode, headers } = await call('mine');
    expect([statusCode, headers['Cache-Control']]).toEqual([503, 'no-store']);
  });
});
