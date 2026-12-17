/**
 * 5-4-3-2-1 grounding (roadmap F3): five short steps, one per sense, counting down. A widely
 * taught way to bring attention back to the room (University of Rochester Medical Center;
 * Cleveland Clinic). Its trial evidence is limited, so it's offered as an option, never as a
 * treatment. Pure logic only: no timers, so it works the same offline and with reduced motion.
 */

export type Sense = 'see' | 'feel' | 'hear' | 'smell' | 'taste';

export interface GroundingStep {
  sense: Sense;
  /** How many things to notice: 5, 4, 3, 2, 1. */
  count: number;
  /** The step's heading, e.g. "5 things you can see". */
  title: string;
  /** One plain, gentle line of guidance. */
  guide: string;
}

export const GROUNDING_STEPS: readonly GroundingStep[] = [
  {
    sense: 'see',
    count: 5,
    title: '5 things you can see',
    guide: 'Look around slowly. Small things count: a light, a corner, a colour.',
  },
  {
    sense: 'feel',
    count: 4,
    title: '4 things you can feel',
    guide: 'Your feet on the floor, your clothes, the air on your skin.',
  },
  {
    sense: 'hear',
    count: 3,
    title: '3 things you can hear',
    guide: 'Near or far. A fan, a car outside, your own breathing.',
  },
  {
    sense: 'smell',
    count: 2,
    title: '2 things you can smell',
    guide: 'If nothing comes, notice the air, or think of a smell you like.',
  },
  {
    sense: 'taste',
    count: 1,
    title: '1 thing you can taste',
    guide: 'Whatever is in your mouth now, or a taste you like.',
  },
];

export const GROUNDING_STEP_COUNT = GROUNDING_STEPS.length;

export interface GroundingState {
  /** The step on screen, 0 to 4; equals GROUNDING_STEP_COUNT once finished. */
  index: number;
  /** Dots tapped on the current step (optional counting, never required). */
  marked: readonly boolean[];
  /** Per finished step: true for Next ("I noticed"), false for Skip. */
  noticed: readonly boolean[];
}

export type GroundingAction = { type: 'toggle'; dot: number } | { type: 'next' } | { type: 'skip' };

function emptyMarks(index: number): boolean[] {
  const step = GROUNDING_STEPS[index];
  return step ? Array.from({ length: step.count }, () => false) : [];
}

export function initialGrounding(): GroundingState {
  return { index: 0, marked: emptyMarks(0), noticed: [] };
}

export function isGroundingFinished(state: GroundingState): boolean {
  return state.index >= GROUNDING_STEP_COUNT;
}

export function groundingReducer(state: GroundingState, action: GroundingAction): GroundingState {
  if (isGroundingFinished(state)) return state;
  switch (action.type) {
    case 'toggle': {
      if (!Number.isInteger(action.dot) || action.dot < 0 || action.dot >= state.marked.length) {
        return state;
      }
      const marked = state.marked.slice();
      marked[action.dot] = !marked[action.dot];
      return { ...state, marked };
    }
    case 'next':
    case 'skip': {
      const index = state.index + 1;
      return {
        index,
        marked: emptyMarks(index),
        noticed: [...state.noticed, action.type === 'next'],
      };
    }
  }
}

/**
 * What is saved as `grounded`: true only when the person reached the end and noticed at least
 * one sense; skipping all five is not counted as grounding, and stopping early is false.
 */
export function groundedResult(state: GroundingState, stopped: boolean): boolean {
  return !stopped && isGroundingFinished(state) && state.noticed.some(Boolean);
}

/** The live-region text for a step, e.g. "Step 2 of 5". */
export function groundingProgress(index: number): string {
  return `Step ${String(Math.min(index, GROUNDING_STEP_COUNT - 1) + 1)} of ${String(GROUNDING_STEP_COUNT)}`;
}
