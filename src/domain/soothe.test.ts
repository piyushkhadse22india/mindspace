import { describe, expect, it } from 'vitest';
import {
  hasSootheResult,
  SOOTHE_START,
  sootheBack,
  sootheResult,
  startExercise,
  type SoothePlace,
} from './soothe';

const settle: SoothePlace = { ...SOOTHE_START, stage: 'settle', feeling: 'anxious' };

describe('Soothe: moving about', () => {
  it('goes back from an exercise to the two choices, then to the feelings, then out', () => {
    const choices = sootheBack(startExercise(settle, 'breathing'));
    expect(choices).toMatchObject({ stage: 'settle', feeling: 'anxious' });
    const feelings = choices && sootheBack(choices);
    expect(feelings).toMatchObject({ stage: 'feeling', feeling: 'anxious' });
    expect(feelings && sootheBack(feelings)).toBeNull();
    expect(sootheBack(startExercise(settle, 'grounding'))).toMatchObject({ stage: 'settle' });
  });

  it('has nothing to save until a feeling is named or an exercise is tried', () => {
    expect(hasSootheResult(SOOTHE_START)).toBe(false);
    expect(hasSootheResult(settle)).toBe(true);
    expect(hasSootheResult(startExercise(SOOTHE_START, 'grounding'))).toBe(true);
  });
});

describe('Soothe: what is saved', () => {
  it('counts an exercise as stopped until it is finished', () => {
    expect(sootheResult(startExercise(settle, 'breathing'))).toEqual({
      feeling: 'anxious',
      breathed: false,
      grounded: null,
    });
    expect(sootheResult(startExercise(settle, 'grounding'))).toEqual({
      feeling: 'anxious',
      breathed: null,
      grounded: false,
    });
  });

  it.each([
    [null, null, null, null],
    [true, false, true, null],
    [false, true, null, true],
    [true, true, true, null],
    [false, false, false, null],
  ])('breathed %s, grounded %s: keeps %s and %s, never both', (b, g, breathed, grounded) => {
    expect(sootheResult({ ...settle, breathed: b, grounded: g })).toEqual({
      feeling: 'anxious',
      breathed,
      grounded,
    });
  });

  it('keeps a finished minute when it is opened again', () => {
    expect(startExercise({ ...settle, breathed: true }, 'breathing').breathed).toBe(true);
  });
});
