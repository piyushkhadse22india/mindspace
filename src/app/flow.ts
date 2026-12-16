import type { OutcomeSummary } from '../data/thoughts';

/** The main path through the app (specs M2, M4). Other views (History, Help) sit outside it. */
export type Flow =
  | { screen: 'unload' }
  | { screen: 'safety-check'; dumpId: number; night: boolean }
  | { screen: 'separate'; dumpId: number }
  | { screen: 'sort'; dumpId: number }
  | {
      screen: 'closed';
      summary: OutcomeSummary | null;
      laterDumpId?: number;
      /** Set after a completed sort, so the closing screen can ask "Lighter than before?". */
      sortedDumpId?: number;
    };

export type FlowEvent =
  | { type: 'saved'; dumpId: number; needsSafetyCheck: boolean; night: boolean }
  | { type: 'safe-to-continue' }
  | { type: 'went-to-help' }
  | { type: 'separated' }
  | { type: 'saved-without-sorting' }
  | { type: 'sorted'; summary: OutcomeSummary }
  | { type: 'resume'; dumpId: number; separated: boolean }
  | { type: 'sort-now'; dumpId: number }
  | { type: 'start-again' };

export const initialFlow: Flow = { screen: 'unload' };

/** At night, sorting waits for the morning (spec M4). */
const afterSaving = (dumpId: number, night: boolean): Flow =>
  night ? { screen: 'closed', summary: null, laterDumpId: dumpId } : { screen: 'separate', dumpId };

export function flowReducer(state: Flow, event: FlowEvent): Flow {
  switch (event.type) {
    case 'saved':
      return event.needsSafetyCheck
        ? { screen: 'safety-check', dumpId: event.dumpId, night: event.night }
        : afterSaving(event.dumpId, event.night);
    case 'safe-to-continue':
      return state.screen === 'safety-check' ? afterSaving(state.dumpId, state.night) : state;
    case 'went-to-help':
      // After asking for help, don't send the person back into sorting.
      return state.screen === 'safety-check' ? { screen: 'closed', summary: null } : state;
    case 'separated':
      return state.screen === 'separate' ? { screen: 'sort', dumpId: state.dumpId } : state;
    case 'saved-without-sorting':
      return { screen: 'closed', summary: null };
    case 'sorted':
      return state.screen === 'sort'
        ? { screen: 'closed', summary: event.summary, sortedDumpId: state.dumpId }
        : { screen: 'closed', summary: event.summary };
    case 'resume':
      return event.separated
        ? { screen: 'sort', dumpId: event.dumpId }
        : { screen: 'separate', dumpId: event.dumpId };
    case 'sort-now':
      return { screen: 'separate', dumpId: event.dumpId };
    case 'start-again':
      return initialFlow;
  }
}
