import { useCallback, useEffect, useState } from 'react';

/** Views addressed by link. No hash is the main flow. */
export type Route = 'flow' | 'history' | 'look-back' | 'data' | 'play' | 'help';
const HASHES: Record<Exclude<Route, 'flow'>, string> = {
  history: '#history',
  'look-back': '#look-back',
  data: '#data',
  play: '#play',
  help: '#help',
};

export function routeFromHash(hash: string): Route {
  const found = (Object.keys(HASHES) as (keyof typeof HASHES)[]).find((r) => HASHES[r] === hash);
  return found ?? 'flow';
}

export function useRoute() {
  const [route, setRoute] = useState<Route>(() => routeFromHash(window.location.hash));

  useEffect(() => {
    const onHashChange = () => {
      setRoute(routeFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const navigate = useCallback((next: Route) => {
    if (next === 'flow') {
      // Drop the hash without leaving a stray '#' in the address.
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } else {
      window.location.hash = HASHES[next];
    }
    setRoute(next);
  }, []);

  return { route, navigate };
}
