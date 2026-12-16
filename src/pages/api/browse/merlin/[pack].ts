import type { NextApiRequest, NextApiResponse } from 'next';
import { fetchMerlinCards } from '@/api/merlin';
import { parseBrowseRoute } from '@/api/routeParams';
import { merlinCardToCard } from '@/merlin-adapter';
import { Card } from '@/models/Card';

export interface MerlinSetResponse {
  cards: Card[];
  /** Copies per card ID; cards with one copy are left out. */
  copies: Record<string, number>;
}

/** One community set for the play area. Merlin does not let browsers call it directly. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<MerlinSetResponse | { error: string }>,
) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const route = parseBrowseRoute('ms', req.query.pack);
  if (!route) return res.status(404).json({ error: 'Unknown set.' });

  const result = await fetchMerlinCards(route.type);
  if (result.status === 'empty') return res.status(404).json({ error: 'Unknown set.' });
  if (result.status !== 'success') return res.status(503).json({ error: 'This community set is temporarily unavailable.' });

  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).json({
    cards: result.data.map(merlinCardToCard),
    copies: Object.fromEntries(result.data
      .filter(card => Number.isInteger(card.quantity) && (card.quantity as number) > 1 && (card.quantity as number) <= 20)
      .map(card => [card.code, card.quantity as number])),
  });
}
