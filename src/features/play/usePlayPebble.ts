import { useCallback, useEffect, useRef, type RefObject } from 'react';
import {
  ANSWER_MS,
  isAtRest,
  lookTowards,
  NO_PULL,
  shapeOf,
  springOn,
  type Answer,
  type Pull,
  type Spring,
} from '../../domain/companionPlay';
import { prefersReducedMotion } from '../../lib/motion';

const STRETCH_TO: Pull = { x: 0, y: -0.55 };
const STRETCH_HOLD_MS = 380;

/** The movements of an answer, around the base of the pebble. */
const MOVES: Record<Answer, (side: number) => Keyframe[]> = {
  pat: () => [
    { transform: 'none' },
    { transform: 'scale(1.05, 0.93)', offset: 0.22 },
    { transform: 'scale(1.01, 0.985)', offset: 0.42 },
    { transform: 'scale(1.05, 0.94)', offset: 0.64 },
    { transform: 'none' },
  ],
  // Away from the finger, and back.
  boop: (side) => [
    { transform: 'none' },
    { transform: `rotate(${String(-side * 9)}deg) scale(0.97, 1.03)`, offset: 0.3 },
    { transform: `rotate(${String(side * 3)}deg)`, offset: 0.66 },
    { transform: 'none' },
  ],
  tickle: () => [
    { transform: 'none' },
    { transform: 'rotate(-5deg) scale(1.05, 0.95)', offset: 0.12 },
    { transform: 'rotate(5deg) translateY(-3px)', offset: 0.28 },
    { transform: 'rotate(-4.5deg) scale(1.04, 0.96)', offset: 0.45 },
    { transform: 'rotate(4deg) translateY(-2px)', offset: 0.62 },
    { transform: 'rotate(-2deg)', offset: 0.8 },
    { transform: 'none' },
  ],
};

/**
 * Moves the pebble on the play screen: it follows a pulling finger, springs back, plays an answer
 * and looks at things. It writes to the element directly, so a drag never waits for React. With
 * reduced motion it doesn't move its body at all; its eyes still follow (companion.css).
 */
export function usePlayPebble(pebble: RefObject<HTMLButtonElement | null>) {
  const spring = useRef<Spring>({ at: NO_PULL, speed: NO_PULL });
  const target = useRef<Pull>(NO_PULL);
  const frame = useRef<number | null>(null);
  const last = useRef(0);
  const answering = useRef<Animation | null>(null);
  const letGoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const draw = useCallback(
    (pull: Pull) => {
      const style = pebble.current?.style;
      if (!style) return;
      const { skew, scaleX, scaleY } = shapeOf(pull);
      style.setProperty('--skew', `${skew.toFixed(2)}deg`);
      style.setProperty('--wide', scaleX.toFixed(4));
      style.setProperty('--tall', scaleY.toFixed(4));
    },
    [pebble],
  );

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  /** Springs towards `to` until it is still there; one loop, however often it is asked. */
  const springTo = useCallback(
    (to: Pull) => {
      target.current = to;
      if (frame.current !== null) return;
      const step = (now: number) => {
        spring.current = springOn(spring.current, target.current, now - last.current);
        last.current = now;
        if (isAtRest(spring.current, target.current)) {
          spring.current = { at: target.current, speed: NO_PULL };
          frame.current = null;
          draw(target.current);
          return;
        }
        draw(spring.current.at);
        frame.current = requestAnimationFrame(step);
      };
      last.current = performance.now();
      frame.current = requestAnimationFrame(step);
    },
    [draw],
  );

  const pullTo = useCallback(
    (pull: Pull) => {
      if (prefersReducedMotion()) return;
      clearTimeout(letGoTimer.current);
      stop();
      answering.current?.cancel();
      spring.current = { at: pull, speed: NO_PULL };
      draw(pull);
    },
    [draw, stop],
  );

  const letGo = useCallback(() => {
    if (isAtRest(spring.current)) return;
    springTo(NO_PULL);
  }, [springTo]);

  /** The same stretch without dragging (WCAG 2.5.7). */
  const stretch = useCallback(() => {
    if (prefersReducedMotion()) return;
    clearTimeout(letGoTimer.current);
    springTo(STRETCH_TO);
    letGoTimer.current = setTimeout(() => {
      springTo(NO_PULL);
    }, STRETCH_HOLD_MS);
  }, [springTo]);

  const answer = useCallback(
    (kind: Answer, side = 1) => {
      const body = pebble.current?.querySelector('.companion-act');
      if (!body || prefersReducedMotion() || !('animate' in body)) return;
      answering.current?.cancel();
      answering.current = body.animate(MOVES[kind](side), {
        duration: ANSWER_MS[kind],
        easing: 'ease-in-out',
      });
    },
    [pebble],
  );

  /** Looks at a point on the page, or straight ahead. */
  const lookAt = useCallback(
    (point: { x: number; y: number } | null) => {
      const el = pebble.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const to = point
        ? lookTowards(point.x - box.left - box.width / 2, point.y - box.top - box.height / 2)
        : NO_PULL;
      el.style.setProperty('--look-x', `${to.x.toFixed(2)}px`);
      el.style.setProperty('--look-y', `${to.y.toFixed(2)}px`);
    },
    [pebble],
  );

  useEffect(
    () => () => {
      stop();
      clearTimeout(letGoTimer.current);
      answering.current?.cancel();
    },
    [stop],
  );

  return { pullTo, letGo, stretch, answer, lookAt };
}
