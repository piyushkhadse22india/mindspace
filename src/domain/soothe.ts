import type { Feeling } from './feelings';

export type SootheStage = 'feeling' | 'settle' | 'breathing' | 'grounding';

/**
 * Where the person is inside Soothe, and what they have done so far. It lives in the flow, so the
 * browser's Back steps through it and Help now comes back to it.
 */
export interface SoothePlace {
  stage: SootheStage;
  feeling: Feeling | null;
  /** true: the full minute. false: started and stopped. null: not tried. */
  breathed: boolean | null;
  /** true: finished. false: started and stopped. null: not tried. */
  grounded: boolean | null;
}

export const SOOTHE_START: SoothePlace = {
  stage: 'feeling',
  feeling: null,
  breathed: null,
  grounded: null,
};

/** Opens an exercise. It counts as stopped until it is finished, however the person leaves it. */
export function startExercise(
  place: SoothePlace,
  exercise: 'breathing' | 'grounding',
): SoothePlace {
  return exercise === 'breathing'
    ? { ...place, stage: exercise, breathed: place.breathed ?? false }
    : { ...place, stage: exercise, grounded: place.grounded ?? false };
}

/** One step back inside Soothe, or null when Back leaves it. */
export function sootheBack(place: SoothePlace): SoothePlace | null {
  switch (place.stage) {
    case 'breathing':
    case 'grounding':
      return { ...place, stage: 'settle' };
    case 'settle':
      return { ...place, stage: 'feeling' };
    case 'feeling':
      return null;
  }
}

/** Something worth keeping: a feeling was named, or an exercise was tried. */
export function hasSootheResult(place: SoothePlace): boolean {
  return place.feeling !== null || place.breathed !== null || place.grounded !== null;
}

/**
 * What is saved. Only one exercise is ever stored (src/data/responses.ts), so a finished one wins
 * over a stopped one, and breathing over grounding when both ended the same way.
 */
export function sootheResult({ feeling, breathed, grounded }: SoothePlace) {
  const keepGrounding = grounded !== null && (breathed === null || (grounded && !breathed));
  return keepGrounding
    ? { feeling, breathed: null, grounded }
    : { feeling, breathed, grounded: null };
}
