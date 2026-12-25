import { describe, expect, it } from 'vitest';
import { breathingProgress, breathingProgressByBreath, breathingState } from './breathing';

describe('breathingState', () => {
  it.each([
    [0, 'in', 4, 60],
    [3_999, 'in', 1, 57],
    [4_000, 'out', 6, 56],
    [9_999, 'out', 1, 51],
    [10_000, 'in', 4, 50],
    [59_999, 'out', 1, 1],
  ] as const)('at %i ms: breathe %s, %i s left in phase, %i s total', (ms, phase, p, total) => {
    expect(breathingState(ms)).toEqual({ phase, phaseSecondsLeft: p, totalSecondsLeft: total });
  });

  it('is done at 60 s and tolerates negative input', () => {
    expect(breathingState(60_000).phase).toBe('done');
    expect(breathingState(-5).phase).toBe('in');
  });
});

describe('progress through the minute', () => {
  it('fills evenly from 0 to 1 and stops there', () => {
    expect([-5, 0, 15_000, 60_000, 90_000].map(breathingProgress)).toEqual([0, 0, 0.25, 1, 1]);
  });

  it('by breath, moves only when a whole breath is over', () => {
    expect([0, 9_999, 10_000, 19_999, 60_000].map(breathingProgressByBreath)).toEqual([
      0,
      0,
      1 / 6,
      1 / 6,
      1,
    ]);
  });
});
