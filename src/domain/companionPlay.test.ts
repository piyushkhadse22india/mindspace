import { describe, expect, it } from 'vitest';
import {
  blow,
  BUBBLES_AT_ONCE,
  gone,
  isAtRest,
  isWears,
  lookTowards,
  MAX_BUBBLES,
  NO_PULL,
  pop,
  pullFrom,
  shapeOf,
  spotAt,
  springOn,
  WEARS,
  type Bubble,
  type Spring,
} from './companionPlay';

describe('what it wears', () => {
  it('knows its own things and nothing else', () => {
    for (const w of WEARS) expect(isWears(w)).toBe(true);
    for (const w of ['crown', '', null, undefined, 3, {}]) expect(isWears(w)).toBe(false);
  });
});

describe('where it is touched', () => {
  it('has a head, two cheeks and a tummy', () => {
    expect(spotAt(49, 14)).toBe('head');
    expect(spotAt(28, 58)).toBe('cheek');
    expect(spotAt(70, 58)).toBe('cheek');
    expect(spotAt(49, 55)).toBe('tummy');
    expect(spotAt(28, 80)).toBe('tummy');
  });
});

describe('stretching', () => {
  it('gives less the further it is pulled, and never more than it has', () => {
    const near = pullFrom(0, -50).y;
    const far = pullFrom(0, -100).y;
    expect(far).toBeLessThan(near);
    expect(Math.abs(far)).toBeLessThan(2 * Math.abs(near));
    const silly = pullFrom(9_000, -9_000);
    expect(Math.hypot(silly.x, silly.y)).toBeLessThan(1);
    expect(pullFrom(0, 0)).toEqual(NO_PULL);
  });

  it('goes tall and thin, flat and wide, or leans towards the finger', () => {
    const up = shapeOf(pullFrom(0, -120));
    expect(up.scaleY).toBeGreaterThan(1.3);
    expect(up.scaleX).toBeLessThan(1);
    const down = shapeOf(pullFrom(0, 120));
    expect(down.scaleY).toBeLessThan(0.8);
    expect(down.scaleX).toBeGreaterThan(1);
    // Its top follows the finger: a negative skew moves the top to the right.
    expect(shapeOf(pullFrom(120, 0)).skew).toBeLessThan(0);
    expect(shapeOf(NO_PULL).scaleY).toBe(1);
    expect(shapeOf({ x: 0, y: 5 }).scaleY).toBe(0.55);
  });
});

describe('springing back', () => {
  const pulled: Spring = { at: { x: 0.5, y: -0.6 }, speed: NO_PULL };
  const run = (frame: number, ms: number) => {
    let s = pulled;
    let past = false;
    for (let t = 0; t < ms; t += frame) {
      s = springOn(s, NO_PULL, frame);
      if (s.at.y > 0.05) past = true;
    }
    return { s, past };
  };

  it('wobbles past where it started, then is still within two seconds, at any frame rate', () => {
    for (const frame of [1000 / 120, 1000 / 60, 1000 / 30]) {
      const { s, past } = run(frame, 2_000);
      expect(past).toBe(true);
      expect(isAtRest(s)).toBe(true);
    }
    expect(isAtRest(pulled)).toBe(false);
  });

  it('stays sane after a long pause or a clock that went back', () => {
    const late = springOn(pulled, NO_PULL, 60_000);
    expect(Math.hypot(late.at.x, late.at.y)).toBeLessThan(1);
    expect(springOn(pulled, NO_PULL, -50)).toEqual(pulled);
  });
});

describe('looking', () => {
  it('turns towards things, and no further than its face allows', () => {
    expect(lookTowards(400, 0)).toEqual({ x: 5, y: 0 });
    expect(lookTowards(0, -30).y).toBeCloseTo(-1.25);
    expect(lookTowards(0, 0)).toEqual(NO_PULL);
  });
});

describe('bubbles', () => {
  it('come in the same round every time, and stop when the air is full', () => {
    let air: readonly Bubble[] = [];
    air = blow(air, 1);
    expect(air.map((b) => b.id)).toEqual([1, 2, 3, 4]);
    const again = blow([], 9).map(({ left, size }) => ({ left, size }));
    expect(again).toEqual(air.map(({ left, size }) => ({ left, size })));
    for (let id = 5; id < 60; id += BUBBLES_AT_ONCE) air = blow(air, id);
    expect(air).toHaveLength(MAX_BUBBLES);
  });

  it('pop one at a time, and leave', () => {
    const air = pop(blow([], 1), 2);
    expect(air.filter((b) => b.popped).map((b) => b.id)).toEqual([2]);
    expect(gone(air, [1, 2]).map((b) => b.id)).toEqual([3, 4]);
  });
});
