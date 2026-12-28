import { useCallback, useRef, useState } from 'react';

/** The riffle: each card's flight, and how far apart they set off. */
export const RIFFLE = { cards: 6, flight: 480, stagger: 45 };
const RIFFLE_MS = RIFFLE.flight + RIFFLE.stagger * (RIFFLE.cards - 1);
/** How long the still label stays, where motion is unwelcome. */
const SHUFFLED_LABEL_MS = 1500;

export interface Shuffle { stackId: string; run: number; still: boolean; times: number }

/** Piles showing that they were just shuffled. Only a picture: never saved, and not part of undo. */
export const useShuffles = () => {
  const [shuffles, setShuffles] = useState<Shuffle[]>([]);
  /** Numbers each shuffle, so every one is drawn and announced anew. */
  const runs = useRef(0);
  const [lastRun, setLastRun] = useState(0);

  const showShuffle = useCallback((stackId: string) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const run = (runs.current += 1);
    setLastRun(run);
    setShuffles(current => [
      ...current.filter(other => other.stackId !== stackId),
      { stackId, run, still, times: (current.find(other => other.stackId === stackId)?.times ?? 0) + 1 },
    ]);
    window.setTimeout(() => setShuffles(current => current.filter(other => other.run !== run)), still ? SHUFFLED_LABEL_MS : RIFFLE_MS);
  }, []);

  const stopShuffles = useCallback(() => setShuffles([]), []);
  return { shuffles, lastRun, showShuffle, stopShuffles };
};
