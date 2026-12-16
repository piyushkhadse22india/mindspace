import { describe, expect, it } from 'vitest';
import { breathingState } from './breathing';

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
