import type { OutcomeSummary } from '../data/thoughts';

/** The main path through the app (spec M2). Help now is an overlay, kept outside this state. */
export type Flow =
  | { screen: 'unload' }
  | { screen: 'safety-check'; dumpId: number }
  | { screen: 'separate'; dumpId: number }
  | { screen: 'sort'; dumpId: number }
  | { screen: 'closed'; summary: OutcomeSummary | null };

export type FlowEvent =
  | { type: 'saved'; dumpId: number; needsSafetyCheck: boolean }
  | { type: 'safe-to-continue' }
  | { type: 'went-to-help' }
  | { type: 'separated' }
  | { type: 'saved-without-sorting' }
  | { type: 'sorted'; summary: OutcomeSummary }
  | { type: 'resume'; dumpId: number; separated: boolean }
  | { type: 'start-again' };

export const initialFlow: Flow = { screen: 'unload' };

export function flowReducer(state: Flow, event: FlowEvent): Flow {
  switch (event.type) {
    case 'saved':
      return event.needsSafetyCheck
        ? { screen: 'safety-check', dumpId: event.dumpId }
        : { screen: 'separate', dumpId: event.dumpId };
    case 'safe-to-continue':
      return state.screen === 'safety-check' ? { screen: 'separate', dumpId: state.dumpId } : state;
    case 'went-to-help':
      // After asking for help, don't send the person back into sorting.
      return state.screen === 'safety-check' ? { screen: 'closed', summary: null } : state;
    case 'separated':
      return state.screen === 'separate' ? { screen: 'sort', dumpId: state.dumpId } : state;
    case 'saved-without-sorting':
      return { screen: 'closed', summary: null };
    case 'sorted':
      return { screen: 'closed', summary: event.summary };
    case 'resume':
      return event.separated
        ? { screen: 'sort', dumpId: event.dumpId }
        : { screen: 'separate', dumpId: event.dumpId };
    case 'start-again':
      return initialFlow;
  }
}
