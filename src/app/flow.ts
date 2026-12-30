import type { OutcomeSummary } from '../data/thoughts';
import type { OpenQuestion, QuestionState } from '../data/openQuestion';
import { releaseBack, type ReleasePlace } from '../domain/release';
import { sootheBack, type SoothePlace } from '../domain/soothe';

/** Where the person is inside Sort: a thought's card, or the step for its way out. */
export interface SortAt {
  index: number;
  /** The thought at that place, filled in by Sort: one deleted in History moves the others up. */
  thoughtId?: number;
  view: 'card' | 'step';
  /** Which part of the Soothe step is open; absent on its first screen. */
  soothe?: SoothePlace;
  /** Which part of the Release step is open; absent on its first screen. */
  release?: ReleasePlace;
  /**
   * What was typed in the box of Act or Plan and hasn't been saved with its button. Here so that Help
   * now comes back to it, and so that leaving it asks the safety question when it should (H-30).
   */
  words?: string;
}

/** The main path through the app (specs M2, M4). Other views (History, Help) sit outside it. */
export type Flow =
  | { screen: 'unload' }
  /** `resume` is set when the entry was put down earlier: where to go once the person is safe. */
  | {
      screen: 'safety-check';
      dumpId: number;
      night: boolean;
      resume?: { separated: boolean };
      /** Asked on the way out ("Save without sorting"): once safe, close instead of sorting. */
      closing?: true;
      /** Asked about words just changed in History: once safe, History opens again (R24). */
      fromHistory?: true;
    }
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
  | { type: 'saved-without-sorting'; dumpId: number; needsSafetyCheck: boolean }
  | { type: 'sort-at'; at: SortAt }
  | { type: 'sorted'; summary: OutcomeSummary }
  | { type: 'resume'; dumpId: number; separated: boolean; needsSafetyCheck: boolean }
  | { type: 'changed-in-history'; dumpId: number }
  | { type: 'sort-now'; dumpId: number }
  | { type: 'back' }
  | { type: 'start-again' }
  /** Everything was erased, or the question itself can't be drawn: nothing is left to go back to. */
  | { type: 'reset' };

export const initialFlow: Flow = { screen: 'unload' };

/** Where Mindspace opens: at the safety question, if it was on screen when the page was reloaded. */
export function startingFlow({ open }: QuestionState): Flow {
  return open ? { screen: 'safety-check', ...open } : initialFlow;
}

/** The question as it is on screen now, to be kept over a reload; null on any other screen. */
export function questionIn(flow: Flow): OpenQuestion | null {
  if (flow.screen !== 'safety-check') return null;
  const { dumpId, night, resume, closing, fromHistory } = flow;
  return {
    dumpId,
    night,
    ...(resume && { resume }),
    ...(closing && { closing }),
    ...(fromHistory && { fromHistory }),
  };
}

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

/** Back into an entry that was put down earlier. */
const resumed = (dumpId: number, separated: boolean): Flow =>
  separated ? { screen: 'sort', dumpId, at: null } : { screen: 'separate', dumpId };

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
      const soothe = at.view === 'step' && at.soothe ? sootheBack(at.soothe) : null;
      if (soothe) return { ...state, at: { ...at, soothe } };
      const release = at.view === 'step' && at.release ? releaseBack(at.release) : null;
      if (release) return { ...state, at: { ...at, release } };
      // What was done in Soothe stays with the thought, for when its step is opened again.
      if (at.view === 'step') return { ...state, at: { ...at, view: 'card' } };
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
      if (state.screen !== 'safety-check') return state;
      if (state.closing) return { screen: 'closed', summary: null };
      if (state.fromHistory) return initialFlow;
      return state.resume
        ? resumed(state.dumpId, state.resume.separated)
        : afterSaving(state.dumpId, state.night);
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
      return event.needsSafetyCheck
        ? { screen: 'safety-check', dumpId: event.dumpId, night: false, closing: true }
        : { screen: 'closed', summary: null };
    case 'sort-at':
      return state.screen === 'sort' ? { ...state, at: event.at } : state;
    case 'sorted':
      // Only a sort in progress can finish. A late second event (a double tap on the last step)
      // must not replace the close and lose "Lighter than before?" (QA-2).
      return state.screen === 'sort'
        ? { screen: 'closed', summary: event.summary, sortedDumpId: state.dumpId }
        : state;
    case 'resume':
      // Asked again on every return (H-10): the question may never have been answered (a reload,
      // or "Yes" and then Help now), and an earlier "I'm safe" says nothing about now.
      // A question still open (left for History) comes first too, then what the person went on to.
      return event.needsSafetyCheck || state.screen === 'safety-check'
        ? {
            screen: 'safety-check',
            dumpId: event.dumpId,
            night: false,
            resume: { separated: event.separated },
          }
        : resumed(event.dumpId, event.separated);
    case 'changed-in-history':
      // Only sent when the new words call for the question (H-10).
      return { screen: 'safety-check', dumpId: event.dumpId, night: false, fromHistory: true };
    case 'sort-now':
      return { screen: 'separate', dumpId: event.dumpId };
    case 'back':
      return back(state);
    case 'start-again':
      // Like Back: leaving it for History and starting something new doesn't answer it (H-28).
      return state.screen === 'safety-check' ? state : initialFlow;
    case 'reset':
      return initialFlow;
  }
}
