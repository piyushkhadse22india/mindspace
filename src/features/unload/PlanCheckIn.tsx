import { useEffect, useId, useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import type { CompanionMood } from '../../components/Companion';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import {
  getDueCheckIn,
  markOffered,
  recordCheckIn,
  reschedulePlan,
  undoCheckIn,
} from '../../data/checkIns';
import type { CheckIn, Thought } from '../../data/db';
import { describePlannedTime, quickPicks, quickPickTime, type QuickPick } from '../../domain/plan';

interface Props {
  /** The Unload companion's mood: happy once a plan is done, otherwise its own (null). */
  onMood: (mood: CompanionMood | null) => void;
  /** No card before this moment: never straight after closing a session (H-23). */
  from?: number;
}

type View = 'asking' | 'picking';

const RESULTS: Record<CheckIn, string> = {
  done: 'Marked as done. That one can close.',
  rested: 'Letting it rest.',
};

/** Away for this long counts as a new visit, so an answered card can make way for the next one. */
const NEW_VISIT_MS = 30 * 60 * 1000;

/**
 * Plan check-in (PRD R17): one quiet card below the Unload box for a plan whose time has come.
 * Never more than one, never a count, never required, and never in the way of the box.
 * Unload only renders it in daytime, and only while Mindspace is unlocked.
 */
export function PlanCheckIn({ onMood, from = 0 }: Props) {
  const titleId = useId();
  const thoughtId = useId();
  const pickedId = useId();
  const [thought, setThought] = useState<(Thought & { id: number }) | null>(null);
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
  const focusAfterRender = useFocusAfterRender();

  // What is on screen, for the look-up below: nothing, a card still open, or an answered one.
  const shown = useRef<'none' | 'open' | 'answered'>('none');
  useEffect(() => {
    shown.current = result ? 'answered' : thought ? 'open' : 'none';
  }, [result, thought]);

  // Looked up when Unload opens, and again when the app comes back into view: an installed app is
  // often resumed without a reload (QA2-5). Locked or unavailable storage: no card.
  useEffect(() => {
    let cancelled = false;
    let hiddenAt: number | null = null;
    const look = () => {
      if (Date.now() < from) return;
      getDueCheckIn(Date.now())
        .then((due) => {
          if (cancelled || due?.id === undefined || shown.current === 'open') return;
          busy.current = false;
          setView('asking');
          setPick(null);
          setError(null);
          setResult('');
          setThought({ ...due, id: due.id });
          markOffered(due.id).catch(() => undefined);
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
      if (shown.current === 'none' || (shown.current === 'answered' && awayFor >= NEW_VISIT_MS)) {
        look();
      }
    };
    look();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [from]);

  useEffect(() => {
    if (view === 'picking') picksRef.current?.querySelector('input')?.focus();
  }, [view]);

  if (!thought) return null;

  const finish = (message: string, mood: CompanionMood | null, undoable: boolean) => {
    busy.current = false;
    setResult(message);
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
        setView('asking');
        onMood(null);
        focusAfterRender(newTimeRef);
      },
      () => {
        busy.current = false;
        setResult('Couldn’t undo that. You can change it in History.');
      },
    );
  };

  const answer = (checkIn: CheckIn) => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    recordCheckIn(thought.id, checkIn).then(
      // The answer that stands: another tab may have answered first (QA2-9).
      (stands) => {
        finish(RESULTS[stands], stands === 'done' ? 'happy' : null, true);
      },
      () => {
        busy.current = false;
        setError('Couldn’t save that. You can leave it for now.');
      },
    );
  };

  const pickedTime = pick === null ? null : quickPickTime(pick, now).getTime();

  const saveNewTime = () => {
    if (busy.current || pick === null) return;
    // Quick picks are worked out from now; if the card sat open a while, show the fresh time.
    const at = new Date();
    const fresh = quickPickTime(pick, at).getTime();
    if (fresh !== pickedTime) {
      setNow(at);
      setError(`That time has passed. Save ${describePlannedTime(fresh, at)} instead?`);
      return;
    }
    busy.current = true;
    setError(null);
    reschedulePlan(thought.id, fresh).then(
      (answered) => {
        finish(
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
      {result && canUndo && (
        <button type="button" className="btn small" onClick={undo}>
          Undo
        </button>
      )}
      {!result && (
        <section className="d-card check-in rise" aria-labelledby={`${titleId} ${thoughtId}`}>
          <h2 id={titleId} className="check-in-title">
            You planned to come back to:
          </h2>
          <p id={thoughtId} className="check-in-thought">
            {thought.text}
          </p>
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
                options={quickPicks(now)}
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
                  disabled={pick === null}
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
