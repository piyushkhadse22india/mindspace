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
