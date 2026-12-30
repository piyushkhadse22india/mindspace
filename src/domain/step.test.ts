import { describe, expect, it } from 'vitest';
import { onlyBegun, ownStep, stepBelongsTo } from './step';

describe('stepBelongsTo', () => {
  it('is what was noted when the words were written', () => {
    expect(stepBelongsTo({ step: 'Be kind', stepDone: null, stepFor: 'release' })).toBe('release');
    expect(stepBelongsTo({ step: 'Open it', stepDone: null, stepFor: 'plan' })).toBe('plan');
  });

  it('reads thoughts from before it was noted: words were a small step, a bare tick was let go', () => {
    expect(stepBelongsTo({ step: 'Call them', stepDone: true })).toBe('act');
    expect(stepBelongsTo({ step: null, stepDone: true })).toBe('release');
    expect(stepBelongsTo({ step: null, stepDone: null, stepFor: null })).toBeNull();
  });
});

describe('ownStep', () => {
  it('gives the words back only for the way out they were written for', () => {
    const said = { step: 'You did your best', stepDone: true, stepFor: 'release' } as const;
    expect(ownStep({ ...said, outcome: 'release' })).toEqual({
      words: 'You did your best',
      done: true,
    });
    for (const outcome of ['act', 'plan', 'soothe', null] as const) {
      expect(ownStep({ ...said, outcome })).toEqual({ words: null, done: false });
    }
  });
});

describe('onlyBegun', () => {
  const typed = { step: 'Open the fi', stepDone: null, plannedFor: null };
  it('is for words typed in the box of Act or Plan, and never saved with its button', () => {
    expect(onlyBegun({ ...typed, stepFor: 'act' })).toBe(true);
    expect(onlyBegun({ ...typed, stepFor: 'plan' })).toBe(true);
    // Saved: a small step says whether it was done, a plan has its time.
    expect(onlyBegun({ ...typed, stepFor: 'act', stepDone: false })).toBe(false);
    expect(onlyBegun({ ...typed, stepFor: 'plan', plannedFor: 1 })).toBe(false);
    // What someone would tell a friend has a button of its own. And no words are nothing.
    expect(onlyBegun({ ...typed, stepFor: 'release' })).toBe(false);
    expect(onlyBegun({ ...typed, step: null })).toBe(false);
  });
});
