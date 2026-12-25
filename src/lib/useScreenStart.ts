import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Two activations closer together than this are one double tap. */
export const DOUBLE_TAP_MS = 350;

/** The safety question waits longer: nobody has read it yet, and its answer must be their own. */
export const SAFETY_WAIT_MS = 700;

let release: ReturnType<typeof setTimeout> | undefined;

function holdTaps(ms: number): void {
  const root = document.documentElement;
  root.dataset.tapWait = 'true';
  clearTimeout(release);
  release = setTimeout(() => {
    delete root.dataset.tapWait;
  }, ms);
}

/**
 * When what is on screen changes (`key`), its controls wait a moment before taking a tap
 * (global.css): the second half of a double tap must never press what has just appeared under the
 * finger, least of all an answer to the safety question (H-10, QA-2). Help now and the helpline
 * numbers never wait. Only pointers are held back: keyboards and assistive technology are not.
 */
export function useTapWait(key?: unknown, ms = DOUBLE_TAP_MS): void {
  useLayoutEffect(() => {
    holdTaps(ms);
  }, [key, ms]);
}

/**
 * Every screen, and every new part of one (`key`), starts at the top of the page with focus on
 * its heading (WCAG 2.4.3), and waits a moment before it takes a tap. Focus alone isn't enough: it
 * scrolls only as far as it must, which left Help now above the top edge.
 */
export function useScreenStart(
  key?: string | number,
  waitMs = DOUBLE_TAP_MS,
): RefObject<HTMLHeadingElement | null> {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useTapWait(key, waitMs);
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
