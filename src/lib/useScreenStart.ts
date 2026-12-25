import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Two activations closer together than this are one double tap. */
export const DOUBLE_TAP_MS = 350;

/**
 * Finishing buttons share one place on every screen, so when the buttons there change they wait a
 * moment before taking a tap (flow.css): the second half of a double tap must never press the
 * button that has just replaced the one it was meant for (QA-2). Clears itself; never disables
 * anything for keyboards or assistive technology, whose focus has already moved on.
 */
export function useDockWait(inScreen: RefObject<HTMLElement | null>, key: unknown): void {
  useLayoutEffect(() => {
    const screen = inScreen.current?.closest<HTMLElement>('.screen');
    if (!screen) return;
    screen.dataset.dockWait = 'true';
    const id = setTimeout(() => {
      delete screen.dataset.dockWait;
    }, DOUBLE_TAP_MS);
    return () => {
      clearTimeout(id);
    };
  }, [inScreen, key]);
}

/**
 * Every new step, and every new part of one (`key`), starts at the top of the page with focus on
 * its heading (WCAG 2.4.3). Focus alone isn't enough: it scrolls only as far as it must, which
 * left Help now above the top edge.
 */
export function useScreenStart(key?: string | number): RefObject<HTMLHeadingElement | null> {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0;
    headingRef.current?.focus({ preventScroll: true });
  }, [key]);
  return headingRef;
}

/** For repeated presses of one button: true when this one belongs to the press before it. */
export function useDoubleTapGuard(): (event: { timeStamp: number }) => boolean {
  const last = useRef(Number.NEGATIVE_INFINITY);
  return ({ timeStamp }) => {
    if (timeStamp - last.current < DOUBLE_TAP_MS) return true;
    last.current = timeStamp;
    return false;
  };
}
