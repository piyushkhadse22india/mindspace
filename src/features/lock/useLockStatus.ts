import { useEffect, useSyncExternalStore } from 'react';
import { getLockStatus, lockThisTab, subscribeLock } from '../../data/appLock';

export function useLockStatus() {
  return useSyncExternalStore(subscribeLock, getLockStatus);
}

/** Lock again when Mindspace comes back after being hidden for longer than this. */
export const AUTO_LOCK_AFTER_MS = 5 * 60_000;

/**
 * Auto-lock: remembers when the app was hidden and locks on return if it was away too long.
 * Locking happens on return, not on hide, so the draft can still be saved (sealed) as the app hides.
 */
export function useAutoLock() {
  useEffect(() => {
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt !== null && Date.now() - hiddenAt > AUTO_LOCK_AFTER_MS) lockThisTab();
      hiddenAt = null;
    };
    // A page brought back by the browser's Back still holds its key, although Mindspace has asked
    // for the passcode since: ask again (SEC2-8).
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) lockThisTab();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);
}
