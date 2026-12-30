import { useCallback, useEffect, useRef } from 'react';

const KEEP_DELAY_MS = 400;

/** Thoughts whose words couldn't be kept yet. Only which: the words themselves stay in the box. */
const notKept = new Set<number>();

/**
 * Keeps the words in a step's box while they are typed, a moment after each pause and at once when
 * the step closes or the app goes out of view, so a reload or a closed app loses nothing (H-08) and
 * can't carry words past the safety question (H-30). Quietly: the step's own button is what says that
 * something was saved, or that it couldn't be.
 *
 * Words that the box opens with are in storage already, or were, before another tab wrote newer ones.
 * They are written again only if that failed last time.
 */
export function useKeepAsTyped(
  thoughtId: number,
  words: string,
  keep: (thoughtId: number, words: string) => Promise<void>,
): void {
  const box = useRef({ words, kept: notKept.has(thoughtId) ? null : words });

  const write = useCallback(() => {
    const { words: latest, kept } = box.current;
    if (latest === kept) return;
    box.current.kept = latest;
    notKept.add(thoughtId);
    keep(thoughtId, latest).then(
      () => {
        if (box.current.kept === latest) notKept.delete(thoughtId);
      },
      () => {
        // Not kept after all (the lock closing in another tab, say): the next chance tries again.
        if (box.current.kept === latest) box.current.kept = kept;
      },
    );
  }, [thoughtId, keep]);

  useEffect(() => {
    box.current.words = words;
    const timer = setTimeout(write, KEEP_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [words, write]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') write();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', write);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', write);
      write();
    };
  }, [write]);
}
