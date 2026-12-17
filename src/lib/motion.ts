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

interface ViewTransitionLike {
  ready?: Promise<unknown>;
  finished?: Promise<unknown>;
  updateCallbackDone?: Promise<unknown>;
}

interface ViewTransitionDocument {
  startViewTransition?: (update: () => void) => ViewTransitionLike | undefined;
}

/** A transition that is skipped (another one started, or the tab was hidden) rejects its
 *  promises. That is expected, never an error: swallow it so nothing reaches the console. */
function quiet(transition: ViewTransitionLike | undefined): void {
  if (!transition) return;
  for (const p of [transition.ready, transition.finished, transition.updateCallbackDone]) {
    if (p) p.catch(() => undefined);
  }
}

/**
 * Runs a screen change inside a View Transition where the browser supports it and the person
 * allows motion; otherwise just runs it. Behaviour is identical either way: only the look of
 * the change differs. Pass `animate: false` for changes that must stay still: anything to or
 * from Help now or the safety check (docs/design/direction-d.md: never animate Help now).
 */
export function withViewTransition(update: () => void, { animate = true } = {}): void {
  const doc = document as Document & ViewTransitionDocument;
  if (!animate || typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
    update();
    return;
  }
  // If starting the transition throws, still make the change, but never twice.
  const progress = { ran: false };
  try {
    quiet(
      doc.startViewTransition(() => {
        progress.ran = true;
        flushSync(update);
      }),
    );
  } catch {
    if (!progress.ran) update();
  }
}
