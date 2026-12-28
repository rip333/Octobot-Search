import type { Router } from 'next/router';

/** Pages normally open in well under a second, uncached ones included. */
const PATIENCE_MS = 2_000;

/**
 * Next shows nothing while it waits for a page's data or code, so a request that
 * stalls looks like a dead link. When a click has not opened its page in time,
 * load the address in full, as opening it in a new tab would.
 */
export const reloadSlowNavigation = (events: Router['events'], load = (url: string) => window.location.assign(url)): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settle = () => clearTimeout(timer);
  const start = (url: string, { shallow }: { shallow: boolean }) => {
    settle();
    if (!shallow) timer = setTimeout(() => load(url), PATIENCE_MS);
  };

  events.on('routeChangeStart', start);
  events.on('routeChangeComplete', settle);
  events.on('routeChangeError', settle);
  return () => {
    settle();
    events.off('routeChangeStart', start);
    events.off('routeChangeComplete', settle);
    events.off('routeChangeError', settle);
  };
};
