export type ReleaseStage = 'leaf' | 'pretend' | 'heard';

/**
 * Where the person is inside Release. It lives in the flow, like Soothe's place, so the browser's
 * Back steps through it and Help now comes back to it with nothing lost.
 */
export interface ReleasePlace {
  stage: ReleaseStage;
  /**
   * What is in the box but not kept yet, or null when nothing is. Only for the box itself: the
   * companion shows what was kept, never this, because only kept words went past the safety phrase
   * check (H-30).
   */
  draft: string | null;
}

export const RELEASE_START: ReleasePlace = { stage: 'leaf', draft: null };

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
