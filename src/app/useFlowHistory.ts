import { useEffect, useLayoutEffect, useRef } from 'react';
import { routeFromHash, type Route } from './useRoute';

/** Marks the history entry that keeps the browser's Back inside the app during a session. */
const GUARD = { mindspace: 'flow' } as const;

function isGuard(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'mindspace' in state;
}

function pushGuard() {
  window.history.pushState(GUARD, '', window.location.href);
}

/**
 * Android's Back button and the browser's Back step back inside a session instead of leaving
 * Mindspace (UX-2). While a session is open there is always one extra history entry on top; each
 * Back pops it, `onBack` takes one step back in the flow, and the entry goes back on top if the
 * session is still open. Back from Help now or History is left to the hash routes.
 *
 * @param inSession whether Back should stay inside the flow right now
 * @param onBack takes one step back; returns whether the session is still open afterwards
 */
export function useFlowHistory(inSession: boolean, route: Route, onBack: () => boolean) {
  const state = useRef({ inSession, route, onBack });
  useLayoutEffect(() => {
    state.current = { inSession, route, onBack };
  });

  useEffect(() => {
    if (route === 'flow' && inSession && !isGuard(window.history.state)) pushGuard();
  }, [route, inSession]);

  useEffect(() => {
    const onPopState = () => {
      const { inSession: open, route: from, onBack: back } = state.current;
      // A change of route (to or from #help, #history, #data) is the hash router's job.
      if (from !== 'flow' || routeFromHash(window.location.hash) !== 'flow' || !open) return;
      if (back() && !isGuard(window.history.state)) pushGuard();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);
}
