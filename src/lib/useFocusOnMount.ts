import { useEffect, useRef } from 'react';

/**
 * Moves keyboard and screen-reader focus to a part that opens inside a screen (the safety plan's
 * editor), scrolling to it if needed. Whole screens use `useScreenStart` (WCAG 2.4.3).
 */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return ref;
}
