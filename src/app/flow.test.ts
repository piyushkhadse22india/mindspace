import { describe, expect, it } from 'vitest';
import { flowReducer, initialFlow, type Flow } from './flow';

const summary = { act: 1, plan: 0, soothe: 0, release: 0 };

describe('flowReducer', () => {
  it('goes from unload to separate, or to the safety check when needed', () => {
    expect(flowReducer(initialFlow, { type: 'saved', dumpId: 1, needsSafetyCheck: false })).toEqual(
      {
        screen: 'separate',
        dumpId: 1,
      },
    );
    expect(flowReducer(initialFlow, { type: 'saved', dumpId: 1, needsSafetyCheck: true })).toEqual({
      screen: 'safety-check',
      dumpId: 1,
    });
  });

  it('continues from the safety check to separate, or closes after help', () => {
    const check: Flow = { screen: 'safety-check', dumpId: 4 };
    expect(flowReducer(check, { type: 'safe-to-continue' })).toEqual({
      screen: 'separate',
      dumpId: 4,
    });
    expect(flowReducer(check, { type: 'went-to-help' })).toEqual({
      screen: 'closed',
      summary: null,
    });
  });

  it('moves separate → sort → closed with a summary', () => {
    const sort = flowReducer({ screen: 'separate', dumpId: 2 }, { type: 'separated' });
    expect(sort).toEqual({ screen: 'sort', dumpId: 2 });
    expect(flowReducer(sort, { type: 'sorted', summary })).toEqual({ screen: 'closed', summary });
  });

  it('resumes at the right step and starts again from unload', () => {
    expect(flowReducer(initialFlow, { type: 'resume', dumpId: 3, separated: true })).toEqual({
      screen: 'sort',
      dumpId: 3,
    });
    expect(flowReducer(initialFlow, { type: 'resume', dumpId: 3, separated: false })).toEqual({
      screen: 'separate',
      dumpId: 3,
    });
    expect(flowReducer({ screen: 'closed', summary }, { type: 'start-again' })).toEqual(
      initialFlow,
    );
  });

  it('ignores events that do not belong to the current screen', () => {
    expect(flowReducer(initialFlow, { type: 'safe-to-continue' })).toBe(initialFlow);
    expect(flowReducer(initialFlow, { type: 'went-to-help' })).toBe(initialFlow);
    expect(flowReducer(initialFlow, { type: 'separated' })).toBe(initialFlow);
    expect(flowReducer(initialFlow, { type: 'saved-without-sorting' })).toEqual({
      screen: 'closed',
      summary: null,
    });
  });
});
