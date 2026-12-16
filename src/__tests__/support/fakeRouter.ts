import { useSyncExternalStore } from 'react';

/**
 * A stand-in for `next/router` that keeps real history, so tests can prove URL
 * state survives navigation instead of asserting on a spy. Use with
 * `vi.mock('next/router', () => import('@/__tests__/support/fakeRouter'))`.
 */
type Query = Record<string, string | string[] | undefined>;
interface Location { pathname: string; query: Query }

let history: Location[] = [{ pathname: '/', query: {} }];
let position = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

export const resetFakeRouter = (pathname = '/', query: Query = {}) => {
  history = [{ pathname, query }];
  position = 0;
  notify();
};

export const fakeLocation = (): Location => history[position];

const push = async (location: Location) => {
  history = [...history.slice(0, position + 1), location];
  position += 1;
  notify();
  return true;
};

export const goBack = () => { position = Math.max(0, position - 1); notify(); };
export const goForward = () => { position = Math.min(history.length - 1, position + 1); notify(); };

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useRouter = () => {
  const location = useSyncExternalStore(subscribe, fakeLocation, fakeLocation);
  const parameters = new URLSearchParams(Object.entries(location.query)
    .flatMap(([key, value]) => [value ?? []].flat().map(item => [key, item])));
  const asPath = parameters.size > 0 ? `${location.pathname}?${parameters}` : location.pathname;
  return { ...location, asPath, isReady: true, push };
};
