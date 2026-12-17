import type { OutcomeSummary } from '../data/thoughts';

/** Where the person is inside Sort: a thought's card, or the step for its way out. */
export interface SortAt {
  index: number;
  view: 'card' | 'step';
}

/** The main path through the app (specs M2, M4). Other views (History, Help) sit outside it. */
export type Flow =
  | { screen: 'unload' }
  | { screen: 'safety-check'; dumpId: number; night: boolean }
  | { screen: 'separate'; dumpId: number }
  /** `at` is null until Sort has read the thoughts and found the first open one. */
  | { screen: 'sort'; dumpId: number; at: SortAt | null }
  | {
      screen: 'closed';
      summary: OutcomeSummary | null;
      laterDumpId?: number;
      /** Set after a completed sort, so the closing screen can ask "Lighter than before?". */
      sortedDumpId?: number;
      /** After the safety check sent the person to Help now: a plain, quiet close (UX-3). */
      afterCrisis?: boolean;
    };

export type FlowEvent =
  | { type: 'saved'; dumpId: number; needsSafetyCheck: boolean; night: boolean }
  | { type: 'safe-to-continue' }
  | { type: 'went-to-help' }
  | { type: 'separated' }
  | { type: 'saved-without-sorting' }
  | { type: 'sort-at'; at: SortAt }
  | { type: 'sorted'; summary: OutcomeSummary }
  | { type: 'resume'; dumpId: number; separated: boolean }
  | { type: 'sort-now'; dumpId: number }
  | { type: 'back' }
  | { type: 'start-again' };

export const initialFlow: Flow = { screen: 'unload' };

/** At night, sorting waits for the morning (spec M4). */
const afterSaving = (dumpId: number, night: boolean): Flow =>
  night ? { screen: 'closed', summary: null, laterDumpId: dumpId } : { screen: 'separate', dumpId };

/**
 * Screens inside a session. On these the browser's Back steps back through the flow instead of
 * leaving the app (UX-2). Unload is the start, so Back there behaves as usual.
 */
export function isInSession(flow: Flow): boolean {
  return flow.screen !== 'unload';
}

/** Help now and the safety check stay plain: no glow, no animation, no update prompt. */
export function isPlainScreen(flow: Flow): boolean {
  return flow.screen === 'safety-check' || (flow.screen === 'closed' && flow.afterCrisis === true);
}

/** One step back inside the flow (the browser's Back, and "Back to the previous thought"). */
function back(state: Flow): Flow {
  switch (state.screen) {
    case 'unload':
    case 'safety-check':
      // The safety check's question still needs an answer, so Back keeps it on screen.
      return state;
    case 'separate':
      // The entry stays saved and unsorted: Unload offers "Sort what you put down earlier".
      return initialFlow;
    case 'sort': {
      const { at } = state;
      if (!at) return state;
      if (at.view === 'step') return { ...state, at: { index: at.index, view: 'card' } };
      if (at.index > 0) return { ...state, at: { index: at.index - 1, view: 'card' } };
      return { screen: 'separate', dumpId: state.dumpId };
    }
    case 'closed':
      return initialFlow;
  }
}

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
      return state.screen === 'safety-check'
        ? { screen: 'closed', summary: null, afterCrisis: true }
        : state;
    case 'separated':
      return state.screen === 'separate'
        ? { screen: 'sort', dumpId: state.dumpId, at: null }
        : state;
    case 'saved-without-sorting':
      return { screen: 'closed', summary: null };
    case 'sort-at':
      return state.screen === 'sort' ? { ...state, at: event.at } : state;
    case 'sorted':
      // Only a sort in progress can finish. A late second event (a double tap on the last step)
      // must not replace the close and lose "Lighter than before?" (QA-2).
      return state.screen === 'sort'
        ? { screen: 'closed', summary: event.summary, sortedDumpId: state.dumpId }
        : state;
    case 'resume':
      return event.separated
        ? { screen: 'sort', dumpId: event.dumpId, at: null }
        : { screen: 'separate', dumpId: event.dumpId };
    case 'sort-now':
      return { screen: 'separate', dumpId: event.dumpId };
    case 'back':
      return back(state);
    case 'start-again':
      return initialFlow;
  }
}
