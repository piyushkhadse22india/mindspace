import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import type { CompanionMood } from '../../components/Companion';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import {
  lookForDue,
  markOffered,
  recordCheckIn,
  reschedulePlan,
  undoCheckIn,
} from '../../data/checkIns';
import type { CheckIn, Thought } from '../../data/db';
import { describePlannedTime, quickPicks, quickPickTime, type QuickPick } from '../../domain/plan';
import { ownStep } from '../../domain/step';
import { useTapWait } from '../../lib/useScreenStart';

interface Props {
  /** The Unload companion's mood: happy once a plan is done, otherwise its own (null). */
  onMood: (mood: CompanionMood | null) => void;
  /** No card before this moment: never straight after closing a session (H-23). */
  from?: number;
  /** The person's worry time in minutes after midnight, or null when they have none (PRD R26). */
  worryTime?: number | null;
  /** It is that time now: everything due is offered, one after another, as they ask for it. */
  worryTimeNow?: boolean;
  /** In worry time: what is waiting, once that is known. */
  onWaiting?: (waiting: Waiting) => void;
}

/** 'kept': something is, but it isn't offered here. Then nothing is claimed either way. */
export type Waiting = 'some' | 'kept' | 'none';

type View = 'asking' | 'picking';
type Due = Thought & { id: number };

async function findDue(worryTime: boolean): Promise<{ due: Due | null; waiting: Waiting }> {
  const { thought, heldBack } = await lookForDue(Date.now(), undefined, { worryTime });
  if (thought?.id !== undefined) return { due: { ...thought, id: thought.id }, waiting: 'some' };
  return { due: null, waiting: heldBack ? 'kept' : 'none' };
}

const RESULTS: Record<CheckIn, string> = {
  done: 'Marked as done. That one can close.',
  rested: 'Letting it rest.',
};

/** The end of worry time, said by the last answer. Going on worrying isn't asked for. */
const THE_END: Record<Exclude<Waiting, 'some'>, string> = {
  none: 'That’s everything, so your worry time can end here.',
  kept: 'Your worry time can end here.',
};

/** Away for this long counts as a new visit, so an answered card can make way for the next one. */
const NEW_VISIT_MS = 30 * 60 * 1000;

/**
 * Plan check-in (PRD R17): one quiet card below the Unload box for a plan whose time has come.
 * Never more than one, never a count, never required, and never in the way of the box.
 * Unload only renders it in daytime, and only while Mindspace is unlocked.
 *
 * In worry time (PRD R26) it goes on to the next one when the person asks, until nothing is left.
 */
export function PlanCheckIn({
  onMood,
  from = 0,
  worryTime = null,
  worryTimeNow = false,
  onWaiting,
}: Props) {
  const titleId = useId();
  const thoughtId = useId();
  const pickedId = useId();
  const [thought, setThought] = useState<Due | null>(null);
  // Going through what waits, one by one. Started in worry time, it may end after it.
  const [running, setRunning] = useState(false);
  const [next, setNext] = useState<Due | null>(null);
  const [view, setView] = useState<View>('asking');
  const [pick, setPick] = useState<QuickPick | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [result, setResult] = useState('');
  const [canUndo, setCanUndo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const newTimeRef = useRef<HTMLButtonElement>(null);
  const picksRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const focusAfterRender = useFocusAfterRender();

  // One answer's buttons make way for the next ones: half a double tap never presses those.
  useTapWait(`${String(thought?.id)} ${view} ${result}`);

  const show = useCallback((due: Due, inWorryTime: boolean) => {
    busy.current = false;
    setView('asking');
    setPick(null);
    setError(null);
    setResult('');
    setNext(null);
    setRunning(inWorryTime);
    setThought(due);
    markOffered(due.id).catch(() => undefined);
  }, []);

  // What is on screen, for the look-up below: nothing, a card still open, or an answered one.
  const shown = useRef<'none' | 'open' | 'answered'>('none');
  useEffect(() => {
    shown.current = result ? 'answered' : thought ? 'open' : 'none';
  }, [result, thought]);

  // Back after a while: an answer from the visit before can make way for a new card.
  const newVisit = useRef(false);

  // Looked up when Unload opens, when worry time begins, and again when the app comes back into
  // view: an installed app is often resumed without a reload (QA2-5). Locked or unavailable
  // storage: no card.
  useEffect(() => {
    let cancelled = false;
    let hiddenAt: number | null = null;
    const look = () => {
      // The pause after closing a session doesn't hold back a time the person set themselves.
      if (!worryTimeNow && Date.now() < from) return;
      findDue(worryTimeNow)
        .then(({ due, waiting }) => {
          if (cancelled) return;
          if (worryTimeNow) onWaiting?.(waiting);
          if (shown.current === 'none' || (shown.current === 'answered' && newVisit.current)) {
            if (!due) return;
            newVisit.current = false;
            show(due, worryTimeNow);
          } else if (worryTimeNow) {
            // It began while a card or its answer was on screen. That card is the first, and the
            // next one is offered, not swapped in. When it ends, what is on screen stays as it is.
            if (shown.current === 'open') setRunning(true);
            else setNext(due);
          }
        })
        .catch(() => undefined);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const awayFor = hiddenAt === null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      // One card per visit: a quick switch to another app and back doesn't bring the next one.
      if (awayFor >= NEW_VISIT_MS) newVisit.current = true;
      if (shown.current === 'none' || (shown.current === 'answered' && newVisit.current)) look();
    };
    look();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [from, worryTimeNow, show, onWaiting]);

  useEffect(() => {
    if (view === 'picking') picksRef.current?.querySelector('input')?.focus();
  }, [view]);

  if (!thought) return null;

  const finish = async (message: string, mood: CompanionMood | null, undoable: boolean) => {
    // Looked up before anything is said, so the line is read out once, and whole.
    const following =
      running || worryTimeNow ? await findDue(true).catch(() => undefined) : undefined;
    busy.current = false;
    setNext(following?.due ?? null);
    const end = following && following.waiting !== 'some' ? following.waiting : null;
    setResult(end ? `${message} ${THE_END[end]}` : message);
    if (end) onWaiting?.(end);
    setCanUndo(undoable);
    setError(null);
    onMood(mood);
    // The buttons are replaced by the result line: focus goes there, not to the page (A11Y-2).
    focusAfterRender(resultRef);
  };

  /** One mis-tap shouldn't lose a plan (UX2-7). */
  const undo = () => {
    if (busy.current) return;
    busy.current = true;
    undoCheckIn(thought.id).then(
      () => {
        busy.current = false;
        setResult('');
        setNext(null);
        setView('asking');
        onMood(null);
        onWaiting?.('some');
        focusAfterRender(newTimeRef);
      },
      () => {
        busy.current = false;
        setResult('Couldn’t undo that. You can change it in History.');
      },
    );
  };

  const goOn = async () => {
    if (busy.current) return;
    busy.current = true;
    // Looked up again: another tab may have changed, answered or deleted it since.
    const found = await findDue(true).catch(() => null);
    busy.current = false;
    if (!found) return;
    onMood(null);
    // The button that was pressed is gone: focus goes to what it brought (A11Y-2).
    if (found.due) {
      show(found.due, true);
      focusAfterRender(cardRef);
    } else if (found.waiting !== 'some') {
      setNext(null);
      setCanUndo(false);
      setResult(THE_END[found.waiting]);
      onWaiting?.(found.waiting);
      focusAfterRender(resultRef);
    }
  };

  const answer = (checkIn: CheckIn) => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    recordCheckIn(thought.id, checkIn).then(
      // The answer that stands: another tab may have answered first (QA2-9).
      (stands) => {
        void finish(RESULTS[stands], stands === 'done' ? 'happy' : null, true);
      },
      () => {
        busy.current = false;
        setError('Couldn’t save that. You can leave it for now.');
      },
    );
  };

  const pickedTime =
    pick === null ? null : (quickPickTime(pick, now, worryTime)?.getTime() ?? null);

  const saveNewTime = () => {
    if (busy.current || pick === null) return;
    // Quick picks are worked out from now; if the card sat open a while, show the fresh time.
    const at = new Date();
    const fresh = quickPickTime(pick, at, worryTime)?.getTime();
    if (fresh === undefined) return;
    if (fresh !== pickedTime) {
      setNow(at);
      setError(`That time has passed. Save ${describePlannedTime(fresh, at)} instead?`);
      return;
    }
    busy.current = true;
    setError(null);
    reschedulePlan(thought.id, fresh, undefined, undefined, {
      forWorryTime: pick === 'worry-time',
    }).then(
      (answered) => {
        void finish(
          answered ? RESULTS[answered] : `New time: ${describePlannedTime(fresh, at)}.`,
          answered === 'done' ? 'happy' : null,
          false,
        );
      },
      () => {
        busy.current = false;
        setError('Couldn’t save that. You can leave it for now.');
      },
    );
  };

  return (
    <div className="check-in-slot">
      {/* Mounted with the card, so the result is announced when it appears (WCAG 4.1.3). */}
      <p
        ref={resultRef}
        className={result ? 'check-in-result' : 'visually-hidden'}
        role="status"
        tabIndex={-1}
      >
        {result}
      </p>
      {result && (canUndo || next) && (
        <div className="check-in-actions">
          {next && (
            <button type="button" className="btn small" onClick={() => void goOn()}>
              Next one
            </button>
          )}
          {canUndo && (
            <button type="button" className="btn small" onClick={undo}>
              Undo
            </button>
          )}
        </div>
      )}
      {!result && (
        <section
          ref={cardRef}
          className="d-card check-in rise"
          aria-labelledby={`${titleId} ${thoughtId}`}
          tabIndex={-1}
        >
          <h2 id={titleId} className="check-in-title">
            {running ? 'For your worry time:' : 'You planned to come back to:'}
          </h2>
          <p id={thoughtId} className="check-in-thought">
            {thought.text}
          </p>
          {ownStep(thought).words && (
            <p className="check-in-first">You’d start with: {ownStep(thought).words}</p>
          )}
          {running && view === 'asking' && (
            <p className="hint">
              Take a few minutes with it. If it doesn’t bother you any more, let it rest.
            </p>
          )}
          {view === 'asking' ? (
            <div className="check-in-actions">
              <button
                type="button"
                className="btn small"
                aria-describedby={thoughtId}
                onClick={() => {
                  answer('done');
                }}
              >
                It’s done
              </button>
              <button
                ref={newTimeRef}
                type="button"
                className="btn small"
                aria-describedby={thoughtId}
                onClick={() => {
                  setNow(new Date());
                  setView('picking');
                }}
              >
                Not yet
              </button>
              <button
                type="button"
                className="btn small"
                aria-describedby={thoughtId}
                onClick={() => {
                  answer('rested');
                }}
              >
                Let it rest
              </button>
            </div>
          ) : (
            <div ref={picksRef} className="check-in-picks">
              <ChoiceGroup
                legend="When will you come back to it?"
                options={quickPicks(now, worryTime)}
                value={pick}
                onChange={setPick}
              />
              <p id={pickedId} className="hint" aria-live="polite">
                {pickedTime === null ? '' : describePlannedTime(pickedTime, now)}
              </p>
              <div className="check-in-actions">
                <button
                  type="button"
                  className="btn small"
                  disabled={pickedTime === null}
                  aria-describedby={pickedId}
                  onClick={saveNewTime}
                >
                  Save new time
                </button>
                <button
                  type="button"
                  className="btn small link"
                  onClick={() => {
                    setView('asking');
                    setPick(null);
                    focusAfterRender(newTimeRef);
                  }}
                >
                  Back
                </button>
              </div>
            </div>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
