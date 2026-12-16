import { useSyncExternalStore } from 'react';
import { isCerebroCardId } from '@/api/routeParams';
import type { Card } from '@/models/Card';
import { readStored, writeStored } from './browserStorage';

/** Cards opened in this browser, newest first. Never leaves the browser. */
export interface RecentCard {
  id: string;
  name: string;
}

const RECENT_KEY = 'octobot-recent-cards';
const LIMIT = 10;
const NONE: RecentCard[] = [];

let recent: RecentCard[] | null = null;
const listeners = new Set<() => void>();

const isRecentCard = (value: unknown): value is RecentCard => {
  const card = value as Partial<RecentCard> | null;
  return typeof card?.name === 'string' && isCerebroCardId(card.id);
};

const parse = (stored: unknown): RecentCard[] =>
  (Array.isArray(stored) ? stored.filter(isRecentCard).slice(0, LIMIT) : NONE);

const current = (): RecentCard[] => (recent ??= parse(readStored(RECENT_KEY)));

const save = (cards: RecentCard[]) => {
  recent = cards;
  writeStored(RECENT_KEY, cards);
  listeners.forEach(listener => listener());
};

/** Two cards can share a name, so the subname is part of what a reader sees. */
export const rememberCard = ({ Id, Name, Subname }: Pick<Card, 'Id' | 'Name' | 'Subname'>) => {
  // Read again first: another tab may have added cards since this one loaded.
  const others = parse(readStored(RECENT_KEY)).filter(({ id }) => id !== Id);
  save([{ id: Id, name: Subname ? `${Name} (${Subname})` : Name }, ...others].slice(0, LIMIT));
};

export const forgetRecentCards = () => save(NONE);

const subscribe = (listener: () => void) => {
  const reload = (event: StorageEvent) => {
    if (event.key !== RECENT_KEY && event.key !== null) return;
    recent = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', reload);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', reload);
  };
};

/** Empty on the server and during hydration, then filled from the browser. */
export const useRecentCards = (): RecentCard[] => useSyncExternalStore(subscribe, current, () => NONE);
