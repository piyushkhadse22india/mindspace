import { describe, expect, it } from 'vitest';
import {
  secondQuestionFor,
  suggestOutcome,
  toAnswers,
  type Answers,
  type Outcome,
} from './routing';

describe('suggestOutcome: the six rows of the M2 spec', () => {
  const rows: [Answers, Outcome][] = [
    [{ influence: 'yes', timing: 'now' }, 'act'],
    [{ influence: 'yes', timing: 'later' }, 'plan'],
    [{ influence: 'a-little', timing: 'now' }, 'act'],
    [{ influence: 'a-little', timing: 'later' }, 'plan'],
    [{ influence: 'no', intensity: 'strong' }, 'soothe'],
    [{ influence: 'no', intensity: 'manageable' }, 'release'],
  ];
  it.each(rows)('%o → %s', (answers, outcome) => {
    const s = suggestOutcome(answers);
    expect(s.outcome).toBe(outcome);
    expect(s.reason.length).toBeGreaterThan(10);
  });
});

describe('secondQuestionFor', () => {
  it('asks about timing when the person can act, feeling strength when not', () => {
    expect(secondQuestionFor('yes')).toBe('timing');
    expect(secondQuestionFor('a-little')).toBe('timing');
    expect(secondQuestionFor('no')).toBe('intensity');
  });
});

describe('toAnswers', () => {
  it('needs both questions answered for the right branch', () => {
    expect(toAnswers(null, 'now', null)).toBeNull();
    expect(toAnswers('yes', null, 'strong')).toBeNull();
    expect(toAnswers('no', 'now', null)).toBeNull();
    expect(toAnswers('yes', 'later', null)).toEqual({ influence: 'yes', timing: 'later' });
    expect(toAnswers('no', null, 'strong')).toEqual({ influence: 'no', intensity: 'strong' });
  });
});
