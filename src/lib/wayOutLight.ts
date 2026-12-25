import { useLayoutEffect, useSyncExternalStore } from 'react';
import type { Outcome } from '../domain/routing';

let current: Outcome | null = null;
const listeners = new Set<() => void>();

function set(next: Outcome | null) {
  if (next === current) return;
  current = next;
  for (const notify of listeners) notify();
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** While this screen is open, the light behind the app belongs to this way out (null: none). */
export function useWayOutLight(outcome: Outcome | null): void {
  useLayoutEffect(() => {
    set(outcome);
    return () => {
      set(null);
    };
  }, [outcome]);
}

/** The way out whose light is on, or null for the usual one. */
export function useCurrentLight(): Outcome | null {
  return useSyncExternalStore(subscribe, () => current);
}
