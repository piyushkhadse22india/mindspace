import { describe, expect, it } from 'vitest';
import {
  AFTER_STROKE_MS,
  BLINK_SHUT_MS,
  cancelTouch,
  GESTURES,
  HOLD_MS,
  letGo,
  MAX_LEAN_DEG,
  moveOver,
  nextChangeAt,
  PRESS_MS,
  pressDown,
  REACT_MS,
  SETTLED_MS,
  tapLanded,
  tapOnce,
  UNTOUCHED,
  viewAt,
  type TouchState,
} from './companionTouch';

/** Presses for 60 ms, as a finger does. */
function tapAt(state: TouchState, at: number): TouchState {
  return letGo(pressDown(state, at), at + 60);
}

/** Follows the view from `from` until nothing more changes by itself, as the component does. */
function play(state: TouchState, from: number, canHold = false) {
  const seen = [{ at: from, ...viewAt(state, from, canHold) }];
  let at = nextChangeAt(state, from, canHold);
  while (at !== null) {
    seen.push({ at, ...viewAt(state, at, canHold) });
    at = nextChangeAt(state, at, canHold);
  }
  return seen;
}

describe('a tap', () => {
  it('squashes at once, springs back after 90 ms and rests by 900 ms', () => {
    const down = pressDown(UNTOUCHED, 1000);
    expect(viewAt(down, 1000)).toMatchObject({ pose: 'press', face: 'smile', glow: 'lift' });
    // Lifted after 60 ms: the squash still gets its full 90 ms.
    const up = letGo(down, 1060);
    expect(viewAt(up, 1060).pose).toBe('press');
    expect(viewAt(up, 1000 + PRESS_MS).pose).toBe('smile');
    expect(PRESS_MS + REACT_MS).toBe(900);
    expect(viewAt(up, 1899).face).toBe('smile');
    expect(viewAt(up, 1900)).toEqual({
      pose: 'rest',
      face: 'rest',
      glow: 'rest',
      lean: 0,
      settled: false,
    });
  });

  it('answers with smile, slow blink, lean and hop, always in that order', () => {
    let state = UNTOUCHED;
    const order: string[] = [];
    // Slow taps, so it never settles.
    for (let i = 0; i < 9; i++) {
      const at = i * 2000;
      state = tapAt(state, at);
      order.push(viewAt(state, at + 100).pose);
    }
    expect(order).toEqual([...GESTURES, ...GESTURES, 'smile']);
  });

  it('opens the eyes again before a slow blink ends', () => {
    const state = tapAt(tapAt(UNTOUCHED, 0), 2000);
    const shut = 2000 + PRESS_MS;
    expect(viewAt(state, shut)).toMatchObject({ pose: 'blink', face: 'closed' });
    expect(viewAt(state, shut + BLINK_SHUT_MS)).toMatchObject({ pose: 'blink', face: 'rest' });
  });

  it('counts a click with no press (Enter, a screen reader) as one whole tap', () => {
    const state = tapOnce(UNTOUCHED, 500);
    expect(tapLanded(UNTOUCHED, state)).toBe(true);
    expect(viewAt(state, 500).pose).toBe('press');
    expect(viewAt(state, 500 + PRESS_MS).pose).toBe('smile');
  });

  it('ends every reaction within 1.5 s', () => {
    let state = UNTOUCHED;
    for (let i = 0; i < GESTURES.length; i++) {
      const at = i * 5000;
      state = tapAt(state, at);
      const last = play(state, at + 60).at(-1);
      expect(last?.pose).toBe('rest');
      expect((last?.at ?? Infinity) - at).toBeLessThanOrEqual(1500);
    }
  });

  it('does nothing when the page takes the touch over to scroll', () => {
    const cancelled = cancelTouch(pressDown(UNTOUCHED, 0));
    expect(viewAt(cancelled, 10)).toMatchObject({ pose: 'rest', face: 'rest' });
    expect(tapLanded(UNTOUCHED, cancelled)).toBe(false);
    // The next real tap still starts the order from the smile.
    expect(viewAt(tapAt(cancelled, 100), 200).pose).toBe('smile');
  });
});

describe('settling', () => {
  const eightTaps = (gap: number) => {
    let state = UNTOUCHED;
    for (let i = 0; i < 8; i++) state = tapAt(state, i * gap);
    return { state, last: 7 * gap + 60 };
  };

  it('calms down on the eighth tap in 4 s, for 4 s', () => {
    const { state, last } = eightTaps(300);
    expect(viewAt(state, last + 100)).toMatchObject({
      pose: 'settle',
      face: 'closed',
      glow: 'soft',
      settled: true,
    });
    expect(viewAt(state, last + 2000)).toMatchObject({ pose: 'rest', face: 'closed' });
    expect(viewAt(state, last + SETTLED_MS)).toMatchObject({ face: 'rest', settled: false });
  });

  it('stays lively for eight taps spread over more than 4 s', () => {
    const { state, last } = eightTaps(700);
    expect(viewAt(state, last + 100)).toMatchObject({ pose: 'hop', settled: false });
  });

  it('is not woken, lengthened or rewarded by more tapping', () => {
    let { state } = eightTaps(300);
    const until = state.settledUntil;
    for (let at = 2400; at < 6000; at += 300) {
      state = tapAt(state, at);
      expect(viewAt(state, at + 100)).toMatchObject({ pose: 'settle', face: 'closed' });
    }
    expect(state.settledUntil).toBe(until);
  });

  it('settles again at once if the tapping goes on after the 4 s', () => {
    let { state } = eightTaps(300);
    for (let at = 2400; at < 6_900; at += 300) state = tapAt(state, at);
    expect(viewAt(state, 6_900).settled).toBe(true);
  });
});

describe('a stroke', () => {
  const across = (dx: number, dy: number, toward: number) =>
    moveOver(pressDown(UNTOUCHED, 0), { dx, dy, toward }, 100);

  it('starts after 24 px sideways, and never from an up or down movement', () => {
    expect(viewAt(across(23, 0, 0.5), 100).pose).toBe('press');
    expect(viewAt(across(24, 4, 0.5), 100)).toMatchObject({
      pose: 'stroke',
      face: 'closed',
      glow: 'warm',
    });
    expect(viewAt(across(-24, 4, -0.5), 100).pose).toBe('stroke');
    expect(viewAt(across(26, 60, 0.5), 100).pose).toBe('press');
  });

  it('leans towards the finger, never by more than 4 degrees', () => {
    expect(viewAt(across(30, 0, 0.5), 100).lean).toBe(2);
    expect(viewAt(across(300, 0, 3), 100).lean).toBe(MAX_LEAN_DEG);
    expect(viewAt(across(-300, 0, -3), 100).lean).toBe(-MAX_LEAN_DEG);
  });

  it('opens its eyes 800 ms after the finger lifts, and is not a tap', () => {
    const stroked = across(40, 0, 0.5);
    const lifted = letGo(stroked, 1000);
    expect(tapLanded(stroked, lifted)).toBe(false);
    expect(viewAt(lifted, 1000)).toMatchObject({ pose: 'rest', face: 'closed', lean: 0 });
    expect(viewAt(lifted, 1000 + AFTER_STROKE_MS).face).toBe('rest');
  });
});

describe('press and hold', () => {
  it('breathes in for 4 s and out for 6 s while held, where holding is offered', () => {
    const held = pressDown(UNTOUCHED, 0);
    expect(viewAt(held, HOLD_MS - 1, true).pose).toBe('press');
    expect(viewAt(held, HOLD_MS, true)).toMatchObject({ pose: 'breathe-in', face: 'closed' });
    expect(viewAt(held, HOLD_MS + 3999, true).pose).toBe('breathe-in');
    expect(viewAt(held, HOLD_MS + 4000, true).pose).toBe('breathe-out');
    expect(viewAt(held, HOLD_MS + 10_000, true).pose).toBe('breathe-in');
    expect(viewAt(held, HOLD_MS + 5000, false).pose).toBe('press');
  });

  it('stops by itself after 60 s, six breaths', () => {
    const seen = play(pressDown(UNTOUCHED, 0), 0, true);
    expect(seen.filter((v) => v.pose === 'breathe-in')).toHaveLength(6);
    expect(seen.filter((v) => v.pose === 'breathe-out')).toHaveLength(6);
    expect(seen.at(-1)).toMatchObject({ at: HOLD_MS + 60_000, pose: 'rest', face: 'rest' });
  });

  it('returns when let go, without counting as a tap', () => {
    const held = pressDown(UNTOUCHED, 0);
    const up = letGo(held, 5000, true);
    expect(tapLanded(held, up)).toBe(false);
    expect(viewAt(up, 5000, true)).toMatchObject({ pose: 'rest', face: 'rest' });
  });

  it('keeps breathing when the finger drifts, and stays a tap when it is short', () => {
    const held = pressDown(UNTOUCHED, 0);
    expect(moveOver(held, { dx: 60, dy: 0, toward: 1 }, 2000, true)).toBe(held);
    expect(viewAt(letGo(held, 200, true), 250, true).pose).toBe('smile');
  });

  it('is an ordinary tap, however long, where holding is not offered', () => {
    expect(viewAt(letGo(pressDown(UNTOUCHED, 0), 3000), 3000).pose).toBe('smile');
  });
});

it('ignores a move or a lift with nothing pressed', () => {
  expect(moveOver(UNTOUCHED, { dx: 99, dy: 0, toward: 1 }, 0)).toBe(UNTOUCHED);
  expect(letGo(UNTOUCHED, 0)).toBe(UNTOUCHED);
  expect(cancelTouch(UNTOUCHED)).toBe(UNTOUCHED);
  expect(nextChangeAt(UNTOUCHED, 0)).toBeNull();
});

describe('a browser’s clock, with its fractions of a millisecond', () => {
  it('never misses the start of the breathing, or a turn of the breath', () => {
    const turns = (at: number) => play(pressDown(UNTOUCHED, at), at, true).map(({ pose }) => pose);
    const expected = turns(1_000);
    expect(expected.slice(0, 4)).toEqual(['press', 'breathe-in', 'breathe-out', 'breathe-in']);
    // Chrome's clock counts in tenths; (at + 450) - at is less than 450 for some of these.
    const times = Array.from({ length: 20_000 }, (_, i) => 65_000 + i / 10);
    expect(times.some((at) => at + HOLD_MS - at < HOLD_MS)).toBe(true);
    const missed = times.filter((at) => turns(at).join() !== expected.join());
    expect(missed).toEqual([]);
  });
});
