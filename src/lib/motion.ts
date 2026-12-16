import { flushSync } from 'react-dom';

/** Shared motion values (Direction D). CSS mirrors them as --duration-* and --ease-*. */
export const DURATION = { fast: 120, base: 220, slow: 450 } as const;
export const EASE = {
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  out: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  spring: 'cubic-bezier(0.3, 1.4, 0.5, 1)',
} as const;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

interface ViewTransitionDocument {
  startViewTransition?: (update: () => void) => unknown;
}

/**
 * Runs a screen change inside a View Transition where the browser supports it and the person
 * allows motion; otherwise just runs it. Behaviour is identical either way: only the look of
 * the change differs.
 */
export function withViewTransition(update: () => void): void {
  const doc = document as Document & ViewTransitionDocument;
  if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
    update();
    return;
  }
  try {
    doc.startViewTransition(() => {
      flushSync(update);
    });
  } catch {
    update();
  }
}
