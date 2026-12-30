import type { Outcome } from './routing';

/** What a thought holds from its step (ADR 0017). */
export interface Stepped {
  outcome: Outcome | null;
  step: string | null;
  stepDone: boolean | null;
  stepFor?: Outcome | null;
}

/** The way out that the words and the tick were given for, whatever the thought has now. */
export function stepBelongsTo({
  step,
  stepDone,
  stepFor,
}: Omit<Stepped, 'outcome'>): Outcome | null {
  if (stepFor) return stepFor;
  // Before `stepFor`, only Act wrote words, and a tick without any was Release's.
  if (step !== null) return 'act';
  return stepDone === null ? null : 'release';
}

/**
 * The words and the tick, if they were given for the way out the thought has now. A thought moved
 * to another way out in History keeps them, but they never count as something said there: what
 * someone would tell a friend must not come back as a small step that was done (H-26).
 */
export function ownStep(thought: Stepped): { words: string | null; done: boolean } {
  return thought.outcome !== null && stepBelongsTo(thought) === thought.outcome
    ? { words: thought.step, done: thought.stepDone === true }
    : { words: null, done: false };
}

/**
 * Whether the words were only begun: typed in the box of Act or Plan and never saved with its button.
 * A small step that was saved says whether it was done, and a plan has its time.
 */
export function onlyBegun(
  thought: Omit<Stepped, 'outcome'> & { plannedFor: number | null },
): boolean {
  if (thought.step === null) return false;
  switch (stepBelongsTo(thought)) {
    case 'act':
      return thought.stepDone === null;
    case 'plan':
      return thought.plannedFor === null;
    default:
      return false;
  }
}
