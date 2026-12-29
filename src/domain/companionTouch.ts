import { BREATHING_TOTAL_MS, BREATH_IN_MS, BREATH_OUT_MS, breathingState } from './breathing';

/**
 * How the companion answers touch (R22, ADR 0014). It needs nothing, counts nothing for the
 * person and has no rare or random reaction: the same touches always give the same answers, and
 * many quick taps make it calmer, not livelier.
 *
 * Pure: every function takes the time in ms, on any clock that only goes forward.
 */

/** The squash on the way down; shorter taps still get all of it. */
export const PRESS_MS = 90;
/** From release to stillness: with the press, a tap has settled by 900 ms. */
export const REACT_MS = 810;
/** How long the eyes stay shut in the slow blink. */
export const BLINK_SHUT_MS = 420;
export const SETTLE_TAPS = 8;
export const SETTLE_WINDOW_MS = 4_000;
export const SETTLED_MS = 4_000;
export const STROKE_PX = 24;
export const MAX_LEAN_DEG = 4;
/** After a stroke ends, how long the eyes stay closed. */
export const AFTER_STROKE_MS = 800;
/** A press this long starts the breathing, where holding is offered. */
export const HOLD_MS = 450;

/** The small gestures that follow the hello, always in this order. */
export const GESTURES = ['smile', 'blink', 'lean', 'hop'] as const;
export type Gesture = (typeof GESTURES)[number];

export type TouchPose =
  'rest' | 'press' | Gesture | 'settle' | 'stroke' | 'breathe-in' | 'breathe-out';
export type TouchFace = 'rest' | 'smile' | 'closed';
export type TouchGlow = 'rest' | 'lift' | 'warm' | 'soft';

export interface TouchState {
  readonly press: { readonly at: number; readonly stroking: boolean } | null;
  /** Degrees towards the finger while stroking. */
  readonly lean: number;
  readonly reaction: { readonly kind: Gesture | 'settle'; readonly at: number } | null;
  /** Position in GESTURES of the next tap. */
  readonly next: number;
  /** When the recent taps landed; only those that can still count towards settling. */
  readonly taps: readonly number[];
  readonly settledUntil: number | null;
  readonly strokedUntil: number | null;
}

export interface TouchView {
  readonly pose: TouchPose;
  readonly face: TouchFace;
  readonly glow: TouchGlow;
  readonly lean: number;
  /** Settled: whatever moves, moves a third as much. */
  readonly settled: boolean;
}

export const UNTOUCHED: TouchState = {
  press: null,
  lean: 0,
  reaction: null,
  next: 0,
  taps: [],
  settledUntil: null,
  strokedUntil: null,
};

function isSettled(state: TouchState, now: number): boolean {
  return state.settledUntil !== null && now < state.settledUntil;
}

function recentTaps(state: TouchState, now: number): readonly number[] {
  return state.taps.filter((at) => now - at <= SETTLE_WINDOW_MS);
}

/** What a tap landing now would do, so the face can start answering while the finger is down. */
function answerTo(state: TouchState, now: number): Gesture | 'settle' {
  if (isSettled(state, now) || recentTaps(state, now).length + 1 >= SETTLE_TAPS) return 'settle';
  return GESTURES[state.next % GESTURES.length] ?? 'smile';
}

function isBreathing(state: TouchState, now: number, canHold: boolean): boolean {
  return (
    canHold && state.press !== null && !state.press.stroking && now - state.press.at >= HOLD_MS
  );
}

export function pressDown(state: TouchState, now: number): TouchState {
  return {
    ...state,
    // Whole milliseconds. The browser's clock has fractions, and with those (at + 450) - at can be a hair
    // less than 450: the breathing then began, or turned, one whole breath late.
    press: { at: Math.floor(now), stroking: false },
    lean: 0,
    reaction: null,
    strokedUntil: null,
  };
}

/**
 * The finger moved while down: `dx` and `dy` from where it landed, in px, and `toward`, where it is
 * across the pebble (-1 at the left edge, 0 in the middle, 1 at the right edge).
 */
export function moveOver(
  state: TouchState,
  { dx, dy, toward }: { dx: number; dy: number; toward: number },
  now: number,
  canHold = false,
): TouchState {
  if (!state.press || isBreathing(state, now, canHold)) return state;
  const stroking =
    state.press.stroking || (Math.abs(dx) >= STROKE_PX && Math.abs(dx) > Math.abs(dy));
  if (!stroking) return state;
  const lean = Math.min(1, Math.max(-1, toward)) * MAX_LEAN_DEG;
  return { ...state, press: { ...state.press, stroking }, lean, reaction: null };
}

/** The finger, or the key, came up. Only a tap answers; a stroke or a held breath just ends. */
export function letGo(state: TouchState, now: number, canHold = false): TouchState {
  if (!state.press) return state;
  const up: TouchState = { ...state, press: null, lean: 0 };
  if (state.press.stroking) return { ...up, strokedUntil: now + AFTER_STROKE_MS };
  if (isBreathing(state, now, canHold)) return up;

  const kind = answerTo(state, now);
  const at = Math.max(now, state.press.at + PRESS_MS);
  const taps = [...recentTaps(state, now), now].slice(-SETTLE_TAPS);
  if (kind !== 'settle') {
    return { ...up, taps, reaction: { kind, at }, next: (state.next + 1) % GESTURES.length };
  }
  return {
    ...up,
    taps,
    reaction: { kind, at },
    settledUntil: isSettled(state, now) ? state.settledUntil : now + SETTLED_MS,
  };
}

/** Enter, Space or a screen reader's "activate": a whole tap in one go. */
export function tapOnce(state: TouchState, now: number): TouchState {
  return letGo(pressDown(state, now), now);
}

/** The page took the touch over (scrolling), or it ended somewhere else: nothing happened. */
export function cancelTouch(state: TouchState): TouchState {
  return state.press ? { ...state, press: null, lean: 0 } : state;
}

/** True when `next` holds a tap that `before` didn't: the moment to vibrate or announce. */
export function tapLanded(before: TouchState, next: TouchState): boolean {
  return next.reaction !== null && next.reaction !== before.reaction;
}

function faceFor(kind: Gesture | 'settle'): TouchFace {
  return kind === 'blink' || kind === 'settle' ? 'closed' : 'smile';
}

export function viewAt(state: TouchState, now: number, canHold = false): TouchView {
  const settled = isSettled(state, now);
  const resting: TouchView = settled
    ? { pose: 'rest', face: 'closed', glow: 'soft', lean: 0, settled }
    : { pose: 'rest', face: 'rest', glow: 'rest', lean: 0, settled };

  if (state.press) {
    if (state.press.stroking) {
      return { pose: 'stroke', face: 'closed', glow: 'warm', lean: state.lean, settled };
    }
    if (isBreathing(state, now, canHold)) {
      const { phase } = breathingState(now - state.press.at - HOLD_MS);
      if (phase === 'done') return resting;
      const pose = phase === 'in' ? 'breathe-in' : 'breathe-out';
      return { pose, face: 'closed', glow: phase === 'in' ? 'warm' : 'soft', lean: 0, settled };
    }
    const kind = answerTo(state, state.press.at);
    return { ...resting, pose: 'press', face: faceFor(kind), glow: settled ? 'soft' : 'lift' };
  }

  if (state.reaction && now < state.reaction.at + REACT_MS) {
    const { kind, at } = state.reaction;
    const glow = kind === 'settle' ? 'soft' : 'lift';
    if (now < at) return { ...resting, pose: 'press', face: faceFor(kind), glow };
    const opened = kind === 'blink' && now >= at + BLINK_SHUT_MS;
    return { ...resting, pose: kind, face: opened ? 'rest' : faceFor(kind), glow };
  }

  if (state.strokedUntil !== null && now < state.strokedUntil) {
    return { ...resting, face: 'closed', glow: 'warm' };
  }
  return resting;
}

/** When the view next changes by itself, or null when only another touch can change it. */
export function nextChangeAt(state: TouchState, now: number, canHold = false): number | null {
  const moments: number[] = [];
  if (state.press && !state.press.stroking && canHold) {
    const start = state.press.at + HOLD_MS;
    moments.push(start, start + BREATHING_TOTAL_MS);
    const cycle = BREATH_IN_MS + BREATH_OUT_MS;
    for (let t = 0; t < BREATHING_TOTAL_MS; t += cycle) {
      moments.push(start + t, start + t + BREATH_IN_MS);
    }
  }
  if (state.reaction) {
    const { kind, at } = state.reaction;
    moments.push(at, at + REACT_MS);
    if (kind === 'blink') moments.push(at + BLINK_SHUT_MS);
  }
  if (state.strokedUntil !== null) moments.push(state.strokedUntil);
  if (state.settledUntil !== null) moments.push(state.settledUntil);
  const ahead = moments.filter((at) => at > now);
  return ahead.length > 0 ? Math.min(...ahead) : null;
}
