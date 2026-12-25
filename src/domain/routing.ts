/**
 * Suggests a way out for a thought from two answers (ADR 0007, spec M2).
 * Q1 asks about influence. Q2 depends on it: timing if the person can act,
 * feeling strength if they can't (the practical vs hypothetical worry distinction).
 */
export type Influence = 'yes' | 'a-little' | 'no';
export type Timing = 'now' | 'later';
export type Intensity = 'strong' | 'manageable';
export type Outcome = 'act' | 'plan' | 'soothe' | 'release';

export type SecondQuestion = 'timing' | 'intensity';

export type Answers =
  { influence: 'yes' | 'a-little'; timing: Timing } | { influence: 'no'; intensity: Intensity };

export interface Suggestion {
  outcome: Outcome;
  reason: string;
}

interface OutcomeWords {
  label: string;
  action: string;
  description: string;
  /** What it gives the person, as the suggestion's headline. */
  benefit: string;
}

export const OUTCOMES: Record<Outcome, OutcomeWords> = {
  act: {
    label: 'Act',
    action: 'Act on it',
    benefit: 'Do one small step now',
    description: 'Do one small step now.',
  },
  plan: {
    label: 'Plan',
    action: 'Plan it',
    benefit: 'Park it for later',
    description: 'Park it with a time to deal with it.',
  },
  soothe: {
    label: 'Soothe',
    action: 'Soothe first',
    benefit: 'Calm your body first',
    description: 'Calm your body first. Solve later.',
  },
  release: {
    label: 'Release',
    action: 'Release it',
    benefit: 'Step back and let it rest',
    description: 'Step back from the thought and let it rest.',
  },
};

export const OUTCOME_ORDER: readonly Outcome[] = ['act', 'plan', 'soothe', 'release'];

export function secondQuestionFor(influence: Influence): SecondQuestion {
  return influence === 'no' ? 'intensity' : 'timing';
}

export function suggestOutcome(answers: Answers): Suggestion {
  if (answers.influence === 'no') {
    return answers.intensity === 'strong'
      ? { outcome: 'soothe', reason: 'You can’t change this, and the feeling is strong right now.' }
      : { outcome: 'release', reason: 'You can’t change this, and you can let it rest.' };
  }
  const can = answers.influence === 'yes' ? 'You can do something' : 'You can do a little';
  return answers.timing === 'now'
    ? { outcome: 'act', reason: `${can}, and it needs attention now.` }
    : { outcome: 'plan', reason: `${can}, and it can wait.` };
}

/** Builds complete answers from stored partial ones, or null if a question is unanswered. */
export function toAnswers(
  influence: Influence | null,
  timing: Timing | null,
  intensity: Intensity | null,
): Answers | null {
  if (influence === null) return null;
  if (influence === 'no') return intensity ? { influence, intensity } : null;
  return timing ? { influence, timing } : null;
}
