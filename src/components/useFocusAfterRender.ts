import { useCallback, useEffect, useState, type RefObject } from 'react';

/**
 * Moves focus to an element after the render that shows it, for controls that replace
 * themselves (a confirm panel opening, a form closing). Without it focus falls to <body> and
 * keyboard and screen-reader users lose their place (WCAG 2.4.3, A11Y-2).
 *
 * Call the returned function in the same event as the state change that renders the target.
 * The request is state, so it commits together with that change: an effect left over from an
 * earlier render can never use it up before the target exists.
 */
export function useFocusAfterRender() {
  const [request, setRequest] = useState<{ target: RefObject<HTMLElement | null> } | null>(null);
  useEffect(() => {
    request?.target.current?.focus();
  }, [request]);
  return useCallback((target: RefObject<HTMLElement | null>) => {
    setRequest({ target });
  }, []);
}
