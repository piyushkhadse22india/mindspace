import { describe, expect, it } from 'vitest';
import {
  GROUNDING_STEP_COUNT,
  GROUNDING_STEPS,
  groundedResult,
  groundingProgress,
  groundingReducer,
  initialGrounding,
  isGroundingFinished,
  type GroundingAction,
  type GroundingState,
} from './grounding';

const run = (actions: GroundingAction[], from: GroundingState = initialGrounding()) =>
  actions.reduce(groundingReducer, from);

describe('grounding steps', () => {
  it('count down 5-4-3-2-1 through see, feel, hear, smell, taste', () => {
    expect(GROUNDING_STEP_COUNT).toBe(5);
    expect(GROUNDING_STEPS.map((s) => [s.count, s.sense])).toEqual([
      [5, 'see'],
      [4, 'feel'],
      [3, 'hear'],
      [2, 'smell'],
      [1, 'taste'],
    ]);
  });

  it('use plain, calm words: the number in the title, one short line, no exclamation marks', () => {
    for (const s of GROUNDING_STEPS) {
      expect(s.title).toMatch(new RegExp(`^${String(s.count)} things? you can ${s.sense}$`));
      expect(s.guide.length).toBeLessThanOrEqual(80);
      expect(`${s.title} ${s.guide}`).not.toMatch(/!/);
    }
    expect(GROUNDING_STEPS[4]?.title).toBe('1 thing you can taste');
  });
});

describe('groundingReducer', () => {
  it('starts on the first step with one empty dot per thing to notice', () => {
    const s = initialGrounding();
    expect(s).toEqual({ index: 0, marked: [false, false, false, false, false], noticed: [] });
    expect(isGroundingFinished(s)).toBe(false);
  });

  it('toggles dots on and off, and ignores dots that are not there', () => {
    let s = run([
      { type: 'toggle', dot: 1 },
      { type: 'toggle', dot: 3 },
    ]);
    expect(s.marked).toEqual([false, true, false, true, false]);
    s = run([{ type: 'toggle', dot: 1 }], s);
    expect(s.marked).toEqual([false, false, false, true, false]);
    for (const dot of [-1, 5, 1.5, Number.NaN]) {
      expect(groundingReducer(s, { type: 'toggle', dot })).toBe(s);
    }
  });

  it('Next and Skip both move on, with fresh dots sized for the next step', () => {
    const s = run([{ type: 'toggle', dot: 0 }, { type: 'next' }, { type: 'skip' }]);
    expect(s.index).toBe(2);
    expect(s.marked).toEqual([false, false, false]);
    expect(s.noticed).toEqual([true, false]);
  });

  it('finishes after the fifth step and then ignores further actions', () => {
    const done = run([
      { type: 'next' },
      { type: 'next' },
      { type: 'skip' },
      { type: 'next' },
      { type: 'next' },
    ]);
    expect(isGroundingFinished(done)).toBe(true);
    expect(done.marked).toEqual([]);
    expect(done.noticed).toEqual([true, true, false, true, true]);
    expect(groundingReducer(done, { type: 'next' })).toBe(done);
    expect(groundingReducer(done, { type: 'toggle', dot: 0 })).toBe(done);
  });
});

describe('groundedResult', () => {
  const all = (type: 'next' | 'skip') => run(Array.from({ length: 5 }, () => ({ type })));

  it('is true when the person reached the end and noticed at least one sense', () => {
    expect(groundedResult(all('next'), false)).toBe(true);
    const oneNoticed = run([
      { type: 'skip' },
      { type: 'skip' },
      { type: 'next' },
      { type: 'skip' },
      { type: 'skip' },
    ]);
    expect(groundedResult(oneNoticed, false)).toBe(true);
  });

  it('is false when every step was skipped, when stopped, or when not finished', () => {
    expect(groundedResult(all('skip'), false)).toBe(false);
    expect(groundedResult(all('next'), true)).toBe(false);
    expect(groundedResult(run([{ type: 'next' }]), false)).toBe(false);
  });
});

describe('groundingProgress', () => {
  it('says which step it is, and never goes past 5 of 5', () => {
    expect(groundingProgress(0)).toBe('Step 1 of 5');
    expect(groundingProgress(4)).toBe('Step 5 of 5');
    expect(groundingProgress(5)).toBe('Step 5 of 5');
  });
});
