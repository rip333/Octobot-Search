import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UpstreamResult } from '@/api/result';
import { Card } from '@/models/Card';
import { makeCard } from '@/__tests__/support/makeCard';

const fetchCerebroCards = vi.fn<() => Promise<UpstreamResult<Card[]>>>();
vi.mock('@/api/cerebro', () => ({ fetchCerebroCards: () => fetchCerebroCards() }));

let searchCards: typeof import('./searchCards').searchCards;

beforeEach(async () => {
  vi.resetModules();
  fetchCerebroCards.mockReset();
  ({ searchCards } = await import('./searchCards'));
});

describe('searchCards', () => {
  it('asks Cerebro once for a search that is repeated', async () => {
    fetchCerebroCards.mockResolvedValue({ status: 'success', data: [makeCard({ Id: '1' })] });
    const first = await searchCards('web');
    expect(await searchCards('web')).toEqual(first);
    expect(fetchCerebroCards).toHaveBeenCalledTimes(1);
    await searchCards('spider');
    expect(fetchCerebroCards).toHaveBeenCalledTimes(2);
  });

  it('remembers that nothing matched, but asks again after a failure', async () => {
    fetchCerebroCards.mockResolvedValue({ status: 'unavailable', reason: 'HTTP 503' });
    await searchCards('web');
    fetchCerebroCards.mockResolvedValue({ status: 'empty' });
    expect((await searchCards('web')).result.status).toBe('empty');
    expect(fetchCerebroCards).toHaveBeenCalledTimes(3);
    await searchCards('web');
    expect(fetchCerebroCards).toHaveBeenCalledTimes(3);
  });

  it('forgets the oldest search after twenty', async () => {
    fetchCerebroCards.mockResolvedValue({ status: 'success', data: [makeCard({ Id: '1' })] });
    for (let index = 0; index <= 20; index++) await searchCards(`web${index}`);
    await searchCards('web20');
    expect(fetchCerebroCards).toHaveBeenCalledTimes(21);
    await searchCards('web0');
    expect(fetchCerebroCards).toHaveBeenCalledTimes(22);
  });
});
