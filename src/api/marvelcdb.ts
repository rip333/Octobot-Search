import { requestJson } from './http';
import { UpstreamDataError, isRecord, requiredString } from './parse';
import { UpstreamResult } from './result';

const MARVELCDB_BASE_URL = 'https://marvelcdb.com/api/public';
/** A deck is a few kilobytes plus its author's notes. */
const MAX_DECK_BYTES = 512 * 1024;

/** `deck` is someone's own deck, readable when its owner shares decks; `decklist` is a published one. */
export type MarvelCdbDeckKind = 'deck' | 'decklist';

export interface MarvelCdbDeck {
  heroCode: string;
  /** Copies by card code, including the hero's own cards but not the identity. */
  slots: Record<string, number>;
}

const isCode = (code: string) => /^\d{5}[a-z]?$/i.test(code);

export const parseMarvelCdbDeck = (value: unknown): MarvelCdbDeck => {
  if (!isRecord(value) || !isRecord(value.slots)) throw new UpstreamDataError('Expected a deck from MarvelCDB.');
  const heroCode = requiredString(value.hero_code, 'hero_code');
  const slots = Object.entries(value.slots);
  const valid = isCode(heroCode) && slots.length <= 200 && slots.every(([code, copies]) =>
    isCode(code) && Number.isInteger(copies) && (copies as number) >= 0 && (copies as number) <= 99);
  if (!valid) throw new UpstreamDataError('Unexpected card codes or counts in "slots".');
  return { heroCode, slots: Object.fromEntries(slots) as Record<string, number> };
};

/** MarvelCDB lets browsers call it directly, so this runs in the player's browser. */
export const fetchMarvelCdbDeck = async (
  kind: MarvelCdbDeckKind, id: string, signal: AbortSignal,
): Promise<UpstreamResult<MarvelCdbDeck>> => {
  const endpoint = `marvelcdb/${kind}`;
  const raw = await requestJson({
    endpoint,
    url: `${MARVELCDB_BASE_URL}/${kind}/${encodeURIComponent(id)}`,
    signal,
    maxResponseBytes: MAX_DECK_BYTES,
    // A private deck looks like a network failure here, so do not keep the player waiting.
    retries: 2,
    emptyStatuses: [401, 403, 404],
  });
  if (raw.status !== 'success') return raw;
  // An unknown or private deck is answered with 200 and no body.
  if (!raw.data) return { status: 'empty' };
  try {
    return { status: 'success', data: parseMarvelCdbDeck(raw.data) };
  } catch (error) {
    const reason = error instanceof UpstreamDataError ? error.message : 'unparseable response';
    console.error(`[upstream ${endpoint}] invalid payload: ${reason}`);
    return { status: 'invalid', reason: `${endpoint}: ${reason}` };
  }
};
