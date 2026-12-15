import { useEffect, useRef } from 'react';

/**
 * Moves keyboard and screen-reader focus to an element (usually the screen's heading)
 * when a screen appears, so people know the view changed (WCAG 2.4.3 Focus Order).
 */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return ref;
}
