import { describe, expect, it } from 'vitest';
import type { SoothePlace } from '../domain/soothe';
import { flowReducer, initialFlow, isInSession, isPlainScreen, type Flow } from './flow';

const summary = { act: 1, plan: 0, soothe: 0, release: 0 };

describe('flowReducer', () => {
  it('goes from unload to separate, or to the safety check when needed', () => {
    expect(
      flowReducer(initialFlow, { type: 'saved', dumpId: 1, needsSafetyCheck: false, night: false }),
    ).toEqual({
      screen: 'separate',
      dumpId: 1,
    });
    expect(
      flowReducer(initialFlow, { type: 'saved', dumpId: 1, needsSafetyCheck: true, night: false }),
    ).toEqual({ screen: 'safety-check', dumpId: 1, night: false });
  });

  it('continues from the safety check to separate, or closes after help', () => {
    const check: Flow = { screen: 'safety-check', dumpId: 4, night: false };
    expect(flowReducer(check, { type: 'safe-to-continue' })).toEqual({
      screen: 'separate',
      dumpId: 4,
    });
    expect(flowReducer(check, { type: 'went-to-help' })).toEqual({
      screen: 'closed',
      summary: null,
      afterCrisis: true,
    });
  });

  it('moves separate → sort → closed with a summary', () => {
    const sort = flowReducer({ screen: 'separate', dumpId: 2 }, { type: 'separated' });
    expect(sort).toEqual({ screen: 'sort', dumpId: 2, at: null });
    expect(flowReducer(sort, { type: 'sorted', summary })).toEqual({
      screen: 'closed',
      summary,
      sortedDumpId: 2,
    });
  });

  it('resumes at the right step and starts again from unload', () => {
    expect(
      flowReducer(initialFlow, {
        type: 'resume',
        dumpId: 3,
        separated: true,
        needsSafetyCheck: false,
      }),
    ).toEqual({
      screen: 'sort',
      dumpId: 3,
      at: null,
    });
    expect(
      flowReducer(initialFlow, {
        type: 'resume',
        dumpId: 3,
        separated: false,
        needsSafetyCheck: false,
      }),
    ).toEqual({
      screen: 'separate',
      dumpId: 3,
    });
    expect(flowReducer({ screen: 'closed', summary }, { type: 'start-again' })).toEqual(
      initialFlow,
    );
  });

  it('keeps an open safety question until it is answered, whatever is opened from History (REV8-10)', () => {
    const check: Flow = { screen: 'safety-check', dumpId: 4, night: true };
    // "Put something down", and Back: neither is an answer.
    expect(flowReducer(check, { type: 'start-again' })).toBe(check);
    // Another entry, itself with nothing to ask about: asked first, then on to that one.
    const next = flowReducer(check, {
      type: 'resume',
      dumpId: 9,
      separated: true,
      needsSafetyCheck: false,
    });
    expect(next).toEqual({
      screen: 'safety-check',
      dumpId: 9,
      night: false,
      resume: { separated: true },
    });
    expect(flowReducer(next, { type: 'safe-to-continue' })).toEqual({
      screen: 'sort',
      dumpId: 9,
      at: null,
    });
  });

  it('drops everything, a question too, once all is erased', () => {
    const check: Flow = { screen: 'safety-check', dumpId: 4, night: false };
    expect(flowReducer(check, { type: 'reset' })).toEqual(initialFlow);
    expect(flowReducer({ screen: 'sort', dumpId: 4, at: null }, { type: 'reset' })).toEqual(
      initialFlow,
    );
  });

  it('at night, saves for the morning instead of separating, after any safety check', () => {
    expect(
      flowReducer(initialFlow, { type: 'saved', dumpId: 7, needsSafetyCheck: false, night: true }),
    ).toEqual({ screen: 'closed', summary: null, laterDumpId: 7 });
    const check = flowReducer(initialFlow, {
      type: 'saved',
      dumpId: 7,
      needsSafetyCheck: true,
      night: true,
    });
    expect(check).toEqual({ screen: 'safety-check', dumpId: 7, night: true });
    expect(flowReducer(check, { type: 'safe-to-continue' })).toEqual({
      screen: 'closed',
      summary: null,
      laterDumpId: 7,
    });
    expect(flowReducer(check, { type: 'went-to-help' })).toEqual({
      screen: 'closed',
      summary: null,
      afterCrisis: true,
    });
  });

  it('can sort a night-saved unload now', () => {
    expect(
      flowReducer(
        { screen: 'closed', summary: null, laterDumpId: 7 },
        { type: 'sort-now', dumpId: 7 },
      ),
    ).toEqual({ screen: 'separate', dumpId: 7 });
  });

  it('ignores events that do not belong to the current screen', () => {
    expect(flowReducer(initialFlow, { type: 'safe-to-continue' })).toBe(initialFlow);
    expect(flowReducer(initialFlow, { type: 'went-to-help' })).toBe(initialFlow);
    expect(flowReducer(initialFlow, { type: 'separated' })).toBe(initialFlow);
  });

  it('"Save without sorting" closes; words typed on Separate still get the safety question first', () => {
    const separate: Flow = { screen: 'separate', dumpId: 7 };
    const leave = { type: 'saved-without-sorting', dumpId: 7 } as const;
    const closed = { screen: 'closed', summary: null };
    expect(flowReducer(separate, { ...leave, needsSafetyCheck: false })).toEqual(closed);

    const asked = flowReducer(separate, { ...leave, needsSafetyCheck: true });
    expect(asked).toEqual({ screen: 'safety-check', dumpId: 7, night: false, closing: true });
    expect(flowReducer(asked, { type: 'back' })).toBe(asked);
    expect(flowReducer(asked, { type: 'safe-to-continue' })).toEqual(closed);
    expect(flowReducer(asked, { type: 'went-to-help' })).toEqual({ ...closed, afterCrisis: true });
  });

  it('ignores a late "sorted" once the close is showing, keeping "Lighter than before?" (QA-2)', () => {
    const closed = flowReducer(
      { screen: 'sort', dumpId: 2, at: null },
      { type: 'sorted', summary },
    );
    expect(closed).toEqual({ screen: 'closed', summary, sortedDumpId: 2 });
    expect(flowReducer(closed, { type: 'sorted', summary })).toBe(closed);
  });

  it('remembers the card or step inside Sort (QA-1, QA-12)', () => {
    const sort: Flow = { screen: 'sort', dumpId: 2, at: null };
    expect(flowReducer(sort, { type: 'sort-at', at: { index: 1, view: 'step' } })).toEqual({
      screen: 'sort',
      dumpId: 2,
      at: { index: 1, view: 'step' },
    });
    expect(flowReducer(initialFlow, { type: 'sort-at', at: { index: 1, view: 'card' } })).toBe(
      initialFlow,
    );
  });

  it('steps back one place at a time and never leaves mid-session (UX-2)', () => {
    const step: Flow = { screen: 'sort', dumpId: 5, at: { index: 1, view: 'step' } };
    const card1 = flowReducer(step, { type: 'back' });
    expect(card1).toEqual({ screen: 'sort', dumpId: 5, at: { index: 1, view: 'card' } });
    const card0 = flowReducer(card1, { type: 'back' });
    expect(card0).toEqual({ screen: 'sort', dumpId: 5, at: { index: 0, view: 'card' } });
    const separate = flowReducer(card0, { type: 'back' });
    expect(separate).toEqual({ screen: 'separate', dumpId: 5 });
    expect(flowReducer(separate, { type: 'back' })).toEqual(initialFlow);

    const check: Flow = { screen: 'safety-check', dumpId: 5, night: false };
    expect(flowReducer(check, { type: 'back' })).toBe(check);
    expect(flowReducer({ screen: 'closed', summary }, { type: 'back' })).toEqual(initialFlow);
    expect(flowReducer(initialFlow, { type: 'back' })).toBe(initialFlow);
    const loading: Flow = { screen: 'sort', dumpId: 5, at: null };
    expect(flowReducer(loading, { type: 'back' })).toBe(loading);
  });

  it('steps back inside Soothe first: exercise, the two choices, the feeling, then the card', () => {
    const soothe: SoothePlace = {
      stage: 'breathing',
      feeling: 'sad',
      breathed: false,
      grounded: null,
    };
    const breathing: Flow = { screen: 'sort', dumpId: 5, at: { index: 0, view: 'step', soothe } };
    const settle = flowReducer(breathing, { type: 'back' });
    expect(settle).toMatchObject({
      at: { index: 0, view: 'step', soothe: { ...soothe, stage: 'settle' } },
    });
    const feeling = flowReducer(settle, { type: 'back' });
    expect(feeling).toMatchObject({ at: { soothe: { stage: 'feeling', feeling: 'sad' } } });
    // The card, still knowing what was done, so opening the step again forgets nothing.
    expect(flowReducer(feeling, { type: 'back' })).toEqual({
      screen: 'sort',
      dumpId: 5,
      at: { index: 0, view: 'card', soothe: { ...soothe, stage: 'feeling' } },
    });
  });

  it('knows which screens are a session and which stay plain', () => {
    expect(isInSession(initialFlow)).toBe(false);
    expect(isInSession({ screen: 'separate', dumpId: 1 })).toBe(true);
    expect(isPlainScreen({ screen: 'safety-check', dumpId: 1, night: false })).toBe(true);
    expect(isPlainScreen({ screen: 'closed', summary: null, afterCrisis: true })).toBe(true);
    expect(isPlainScreen({ screen: 'closed', summary: null })).toBe(false);
    expect(isPlainScreen(initialFlow)).toBe(false);
  });
});
