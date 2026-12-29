import { describe, expect, it } from 'vitest';
import type { Outcome } from './routing';
import { describeLighter, isQuietWeek, lookBack, type LookBackEntry } from './lookBack';

/** Wednesday 16 December 2026, noon: the look-back covers Thursday 10 to today. */
const NOW = new Date(2026, 11, 16, 12, 0);
const on = (day: number, hour = 10) => new Date(2026, 11, day, hour).getTime();

type Thought = LookBackEntry['thoughts'][number];
let nextId = 1;
function thought(text: string, outcome: Outcome | null, more: Partial<Thought> = {}): Thought {
  return {
    text,
    outcome,
    step: null,
    stepDone: null,
    breathed: null,
    respondedAt: null,
    ...more,
  };
}
function entry(
  createdAt: number,
  thoughts: Thought[],
  dump: Partial<LookBackEntry['dump']> = {},
): LookBackEntry {
  const text = thoughts.map((t) => t.text).join('\n');
  return { dump: { id: nextId++, text, createdAt, ...dump }, thoughts };
}
const step = (words: string, respondedAt: number, stepDone = true) =>
  thought('Something', 'act', { step: words, stepDone, respondedAt });

describe('the look-back: what was done (PRD R25)', () => {
  it('never quotes what someone would tell a friend, wherever the thought was moved (REV6-3)', () => {
    const said = {
      step: 'You did your best with him.',
      stepDone: true,
      stepFor: 'release',
      respondedAt: on(15),
    } as const;
    for (const outcome of ['release', 'act', 'plan'] as const) {
      const { finished, letGo } = lookBack([entry(on(15), [thought('Dad', outcome, said)])], NOW);
      expect(finished).toEqual([]);
      expect(letGo).toBe(outcome === 'release');
    }
  });

  it('covers today and the six days before it, by when something was done', () => {
    const { finished } = lookBack(
      [
        // Put down long ago, done this week.
        entry(on(1), [step('Wrote the title', on(10, 0))]),
        entry(on(9), [step('The evening before', on(9, 23))]),
        entry(on(16), [step('This morning', on(16, 9))]),
      ],
      NOW,
    );
    expect(finished.map((f) => f.words)).toEqual(['This morning', 'Wrote the title']);
  });

  it('says a finished step in its own words, and a finished plan in the thought’s', () => {
    const { finished } = lookBack(
      [
        entry(on(12), [step('Opened the file', on(12))]),
        entry(on(5), [
          thought('Call the bank', 'plan', { checkIn: 'done', checkInAt: on(14) }),
          thought('Fix the bike', 'plan', { checkIn: null }),
        ]),
      ],
      NOW,
    );
    expect(finished.map(({ words, kind }) => ({ words, kind }))).toEqual([
      { words: 'Call the bank', kind: 'plan' },
      { words: 'Opened the file', kind: 'step' },
    ]);
  });

  it('never mentions a step that wasn’t finished, or one that was skipped', () => {
    const result = lookBack(
      [
        entry(on(12), [
          step('Not finished', on(12), false),
          thought('Skipped', 'act', { respondedAt: on(12) }),
          thought('Skipped release', 'release', { respondedAt: on(12) }),
          thought('Stopped breathing', 'soothe', { breathed: false, respondedAt: on(12) }),
          thought('Stopped looking', 'soothe', { grounded: false, respondedAt: on(12) }),
        ]),
      ],
      NOW,
    );
    expect(isQuietWeek(result)).toBe(true);
  });

  it('follows the way out as it is now', () => {
    // Moved from Act to Plan in History: the old step stays stored but isn't this thought's any more.
    const moved = thought('Moved', 'plan', { step: 'Old', stepDone: true, respondedAt: on(12) });
    expect(isQuietWeek(lookBack([entry(on(12), [moved])], NOW))).toBe(true);
  });

  it('keeps to a few, newest first, and says when there is more', () => {
    const many = Array.from({ length: 9 }, (_, i) => step(`Step ${String(i)}`, on(12, i)));
    const result = lookBack([entry(on(12), many)], NOW);
    expect(result.finished).toHaveLength(6);
    expect(result.finished[0]?.words).toBe('Step 8');
    expect(result.moreFinished).toBe(true);
    expect(lookBack([entry(on(12), many.slice(0, 6))], NOW).moreFinished).toBe(false);
  });

  it('says that something was let go, breathed or noticed, and never what', () => {
    const result = lookBack(
      [
        entry(on(12), [
          thought('Secret worry', 'release', { stepDone: true, respondedAt: on(12) }),
          thought('Racing mind', 'soothe', { breathed: true, respondedAt: on(12) }),
          thought('Restless', 'soothe', { grounded: true, respondedAt: on(12) }),
        ]),
      ],
      NOW,
    );
    expect(result).toMatchObject({ letGo: true, breathed: true, lookedAround: true });
    expect(JSON.stringify(result)).not.toMatch(/Secret|Racing|Restless/);
  });

  it('counts a plan that was let rest as something let go', () => {
    const rested = thought('Old plan', 'plan', { checkIn: 'rested', checkInAt: on(15) });
    const result = lookBack([entry(on(2), [rested])], NOW);
    expect(result.letGo).toBe(true);
    expect(JSON.stringify(result)).not.toContain('Old plan');
  });
});

describe('the look-back: lighter days', () => {
  it('names each day once, oldest first, and says nothing about the others', () => {
    const { lighterOn } = lookBack(
      [
        entry(on(16), [], { lighter: true }),
        entry(on(14, 20), [], { lighter: true }),
        entry(on(14, 8), [], { lighter: true }),
        entry(on(13), [], { lighter: false }),
        entry(on(12), [], { lighter: null }),
        entry(on(9), [], { lighter: true }),
      ],
      NOW,
    );
    expect(lighterOn.map((d) => d.getDate())).toEqual([14, 16]);
    expect(describeLighter(lighterOn, 'en-IN')).toBe(
      'You felt lighter after sorting on Monday and Wednesday.',
    );
  });

  it('goes by when it was sorted: written at night, sorted the next morning', () => {
    const overnight = entry(
      on(13, 23),
      [thought('A', 'release', { stepDone: true, respondedAt: on(14, 8) })],
      { lighter: true },
    );
    expect(lookBack([overnight], NOW).lighterOn.map((d) => d.getDate())).toEqual([14]);
  });

  it('joins one, two or more days as a sentence', () => {
    const days = [10, 14, 16].map((d) => new Date(on(d)));
    expect(describeLighter(days.slice(0, 1), 'en-IN')).toBe(
      'You felt lighter after sorting on Thursday.',
    );
    expect(describeLighter(days, 'en-IN')).toBe(
      'You felt lighter after sorting on Thursday, Monday and Wednesday.',
    );
  });
});

describe('the look-back: what has been quiet', () => {
  const twice = (text: string, outcome: Outcome | null = 'plan') => [
    entry(on(1), [thought(text, outcome)]),
    entry(on(5), [thought(text, outcome)]),
  ];
  const thisWeek = entry(on(15), [thought('Buy a new kettle', 'act')]);

  it('names what came up in more than one earlier entry, and not this week', () => {
    const { quiet } = lookBack([...twice('Priya is upset with me'), thisWeek], NOW);
    expect(quiet).toEqual(['Priya is upset with me']);
  });

  it('needs two earlier entries: saying it twice in one is not coming back', () => {
    const once = entry(on(5), [
      thought('Priya is upset with me', 'plan'),
      thought('Priya is upset with me again', 'plan'),
    ]);
    expect(lookBack([once, thisWeek], NOW).quiet).toEqual([]);
  });

  it('is empty when it came up this week, separated or not, or was finished this week', () => {
    const earlier = twice('Call the bank about the loan');
    const sorted = entry(on(15), [thought('Must call the bank about that loan', null)]);
    const unseparated = entry(on(15), [], {
      text: 'The kettle broke. Call the bank about the loan. Rent.',
    });
    expect(lookBack([...earlier, sorted], NOW).quiet).toEqual([]);
    expect(lookBack([...earlier, unseparated], NOW).quiet).toEqual([]);
    const done = entry(on(1), [
      thought('Call the bank about the loan', 'plan', { checkIn: 'done', checkInAt: on(14) }),
    ]);
    expect(lookBack([done, ...earlier.slice(1), thisWeek], NOW).quiet).toEqual([]);
  });

  it('says nothing when nothing was put down this week: then everything would be quiet', () => {
    expect(lookBack(twice('Priya is upset with me'), NOW).quiet).toEqual([]);
  });

  it('leaves out what is more than about a month old', () => {
    const old = [
      entry(new Date(2026, 9, 1).getTime(), [thought('Priya is upset with me', 'plan')]),
      entry(on(5), [thought('Priya is upset with me', 'plan')]),
    ];
    expect(lookBack([...old, thisWeek], NOW).quiet).toEqual([]);
  });

  it('never quotes a thought that was let go', () => {
    const letGo = twice('Priya is upset with me', 'release');
    expect(lookBack([...letGo, thisWeek], NOW).quiet).toEqual([]);
  });

  it('shows at most three', () => {
    const texts = ['Exam results worry', 'Mother health report', 'Landlord deposit money', 'Visa'];
    const all = texts.flatMap((t) => twice(`${t} keeps bothering me`));
    expect(lookBack([...all, thisWeek], NOW).quiet).toHaveLength(3);
  });
});

describe('the look-back: words about suicide or self-harm (H-26)', () => {
  const crisis = entry(on(13), [
    thought('I want to die', null),
    step('Called a friend', on(13)),
    thought('Racing mind', 'soothe', { breathed: true, respondedAt: on(13) }),
  ]);

  it('leaves that entry out whole, and says nothing about it', () => {
    const result = lookBack([{ ...crisis, dump: { ...crisis.dump, lighter: true } }], NOW);
    expect(isQuietWeek(result)).toBe(true);
  });

  it('brings up no old worries in such a week, and never quotes such an entry as quiet', () => {
    const earlier = [on(1), on(5)].map((t) =>
      entry(t, [thought('Priya is upset with me', 'plan')]),
    );
    expect(lookBack([...earlier, crisis], NOW).quiet).toEqual([]);
    const hard = [on(1), on(5)].map((t) =>
      entry(t, [thought('Priya is upset with me', 'plan'), thought('I want to die', null)]),
    );
    const calm = entry(on(15), [thought('Buy a new kettle', 'act')]);
    expect(lookBack([...hard, calm], NOW).quiet).toEqual([]);
  });

  it('leaves out the whole entry when the words are in a small step', () => {
    const entries = [
      entry(
        on(15),
        [
          step('I want to die', on(15, 11)),
          thought('Call the landlord', 'plan', { checkIn: 'done', checkInAt: on(15, 12) }),
        ],
        { lighter: true },
      ),
      entry(on(1), [thought('The exam results', 'plan')]),
      entry(on(3), [thought('The exam results', 'plan')]),
    ];
    expect(isQuietWeek(lookBack(entries, NOW))).toBe(true);
  });
});
