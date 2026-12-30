import { useCallback, useEffect, useRef } from 'react';
import { keepStepWords, saveKindWords } from '../data/responses';
import { normaliseDumpText } from '../domain/dump';
import { needsSafetyCheck } from '../domain/safety';
import { saveWords } from '../features/respond/saveWords';
import type { Flow, FlowEvent } from './flow';
import type { Route } from './useRoute';

/**
 * What someone would tell a friend waits in the flow until they leave the box (ADR 0017). Leaving it by
 * its own buttons or Back is ReleaseStep's business. This is for leaving by the header or the address, to
 * History or Settings, from where that thought may never be opened again (REV7-1): the words are kept,
 * past the same safety phrase check.
 *
 * What is typed in the box of Act or Plan is kept with its thought as it is typed (useKeepAsTyped), so
 * there it is only about the question: it is asked on the way back to the card, too.
 *
 * Help now is not such a way out: it comes back to the box, and nothing ever stands in front of it.
 *
 * Returns whether the safety question is on its way, so nothing else is shown first.
 */
export function useUnkeptWords(
  flow: Flow,
  route: Route,
  /** Locked: nothing can be read or written, and it can wait. */
  locked: boolean,
  dispatch: (event: FlowEvent) => void,
  navigate: (route: Route) => void,
): boolean {
  const at = flow.screen === 'sort' && flow.at?.view === 'step' ? flow.at : null;
  const away = !locked && route !== 'flow' && route !== 'help';
  const left = away && at?.release ? at.release.draft : null;
  const words = left === null ? null : normaliseDumpText(left);

  const latest = useRef({ flow, at, route, dispatch, navigate });
  useEffect(() => {
    latest.current = { flow, at, route, dispatch, navigate };
  });

  /** The same as words put down (H-10), wherever the person has gone since. */
  const ask = useCallback((dumpId: number) => {
    const { route: where, dispatch: send, navigate: go } = latest.current;
    send({ type: 'resume', dumpId, separated: true, needsSafetyCheck: true });
    // Never out of Help now: there it waits behind it, as if it had been open before.
    if (where !== 'help') go('flow');
  }, []);

  useEffect(() => {
    const { flow: from, at: place } = latest.current;
    if (words === null || from.screen !== 'sort' || !place?.release) return;
    const { dumpId } = from;
    const { thoughtId, release } = place;
    // The flow moved on by itself, or the person is back at the box.
    let gone = false;
    saveWords(
      words,
      async () => {
        if (thoughtId === undefined) throw new Error('No thought to keep the words with');
        await saveKindWords(thoughtId, words);
      },
      () => {
        ask(dumpId);
      },
    ).then(
      (goOn) => {
        if (goOn && !gone)
          latest.current.dispatch({
            type: 'sort-at',
            at: { ...place, release: { ...release, draft: null } },
          });
      },
      () => {
        // Couldn't be saved: they are still in the box, for as long as sorting stays open.
      },
    );
    return () => {
      gone = true;
    };
  }, [words, ask]);

  const place = flow.screen === 'sort' ? flow.at : null;
  const leftBox = away || (!locked && route === 'flow' && place?.view === 'card');
  const heavy = leftBox && needsSafetyCheck(place?.words ?? '');
  useEffect(() => {
    const { flow: from } = latest.current;
    if (!heavy || from.screen !== 'sort' || !from.at) return;
    const { dumpId } = from;
    const { thoughtId, words: typed = '' } = from.at;
    void saveWords(
      typed,
      async () => {
        if (thoughtId !== undefined) await keepStepWords(thoughtId, typed);
      },
      () => {
        ask(dumpId);
      },
    );
  }, [heavy, ask]);

  return heavy || (words !== null && needsSafetyCheck(words));
}
