export type ReleaseStage = 'leaf' | 'pretend' | 'heard';

/**
 * Where the person is inside Release. It lives in the flow, like Soothe's place, so the browser's
 * Back steps through it and Help now comes back to it with nothing lost.
 */
export interface ReleasePlace {
  stage: ReleaseStage;
  /** What they would tell the companion, if the thought were its own (PRD R31). */
  words: string;
}

export const RELEASE_START: ReleasePlace = { stage: 'leaf', words: '' };

/** One step back inside Release, or null when Back leaves it. */
export function releaseBack(place: ReleasePlace): ReleasePlace | null {
  switch (place.stage) {
    case 'heard':
      return { ...place, stage: 'pretend' };
    case 'pretend':
      return { ...place, stage: 'leaf' };
    case 'leaf':
      return null;
  }
}
