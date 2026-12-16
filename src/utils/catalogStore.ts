import { useEffect, useSyncExternalStore } from 'react';
import type { CardPack } from '@/models/CardPack';
import type { CardSet, UnofficialCardSet } from '@/models/CardSet';

/**
 * The set and pack lists, shared by every page in the browser.
 *
 * Collection and card pages know IDs but not names. Rather than asking Cerebro
 * again, they read the lists the homepage already generated: from memory after
 * a visit to the homepage, otherwise from its static data file. That file is
 * the one Next itself prefetches for the logo link, so no page gains an
 * upstream request. It is same-origin, so it does not belong under `src/api/`.
 *
 * Unofficial sets are only known after someone opens the unofficial view. They
 * are never fetched from here, because that route is not a static file.
 */
export interface CatalogLists {
  sets: CardSet[];
  packs: CardPack[];
  unofficialSets: UnofficialCardSet[];
}

export interface Catalog extends CatalogLists {
  status: 'loading' | 'ready' | 'unavailable';
}

const EMPTY: Catalog = { status: 'loading', sets: [], packs: [], unofficialSets: [] };

let catalog = EMPTY;
let request: Promise<void> | null = null;
const listeners = new Set<() => void>();

const update = (changes: Partial<Catalog>) => {
  catalog = { ...catalog, ...changes };
  listeners.forEach(listener => listener());
};

export const rememberOfficialLists = (sets: CardSet[], packs: CardPack[]) =>
  update({ status: 'ready', sets, packs });

export const rememberUnofficialSets = (unofficialSets: UnofficialCardSet[]) =>
  update({ unofficialSets });

const loadFromHomepageData = async (buildId: string) => {
  const response = await fetch(`/_next/data/${buildId}/index.json`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const body = await response.json() as { pageProps?: { sets?: CardSet[]; packs?: CardPack[] } };
  const { sets, packs } = body.pageProps ?? {};
  if (!Array.isArray(sets) || !Array.isArray(packs)) throw new Error('Unexpected shape.');
  // A visit to the homepage may have finished first; its lists are at least as new.
  if (catalog.status !== 'ready') rememberOfficialLists(sets, packs);
};

/** Names are an enhancement: on failure the page keeps working without them. */
const loadCatalog = () => {
  const buildId = window.__NEXT_DATA__?.buildId;
  if (!buildId || request || catalog.status === 'ready') return;

  request = loadFromHomepageData(buildId)
    .catch(() => { if (catalog.status !== 'ready') update({ status: 'unavailable' }); })
    .finally(() => { request = null; });
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useCatalog = (): Catalog => {
  const current = useSyncExternalStore(subscribe, () => catalog, () => EMPTY);
  useEffect(loadCatalog, []);
  return current;
};
