import { useEffect, useId, useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import type { CompanionMood } from '../../components/Companion';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import { getDueCheckIn, recordCheckIn, reschedulePlan } from '../../data/checkIns';
import type { CheckIn, Thought } from '../../data/db';
import { describePlannedTime, QUICK_PICKS, quickPickTime, type QuickPick } from '../../domain/plan';

interface Props {
  /** The Unload companion's mood while the card is open: curious, then happy after Done. */
  onMood: (mood: CompanionMood | null) => void;
}

type View = 'asking' | 'picking';

const RESULTS: Record<CheckIn, string> = {
  done: 'Marked as done. That one can close.',
  rested: 'Letting it rest.',
};

/**
 * Plan check-in (PRD R17): one quiet card above the Unload box for the oldest plan whose time has
 * come. Never more than one, never a count, never required: the box below works as usual.
 * Unload only renders it in daytime, and only while Mindspace is unlocked.
 */
export function PlanCheckIn({ onMood }: Props) {
  const titleId = useId();
  const pickedId = useId();
  const [thought, setThought] = useState<(Thought & { id: number }) | null>(null);
  const [view, setView] = useState<View>('asking');
  const [pick, setPick] = useState<QuickPick | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [result, setResult] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const newTimeRef = useRef<HTMLButtonElement>(null);
  const picksRef = useRef<HTMLDivElement>(null);
  const focusAfterRender = useFocusAfterRender();

  // Looked up once per visit to Unload. Locked or unavailable storage: no card.
  useEffect(() => {
    let cancelled = false;
    getDueCheckIn(Date.now())
      .then((due) => {
        if (cancelled || due?.id === undefined) return;
        setThought({ ...due, id: due.id });
        onMood('curious');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [onMood]);

  useEffect(() => {
    if (view === 'picking') picksRef.current?.querySelector('input')?.focus();
  }, [view]);

  if (!thought) return null;

  const finish = (message: string, mood: CompanionMood | null) => {
    setResult(message);
    setError(null);
    onMood(mood);
    // The buttons are replaced by the result line: focus goes there, not to the page (A11Y-2).
    focusAfterRender(resultRef);
  };

  const answer = (checkIn: CheckIn) => {
    if (busy.current) return;
    busy.current = true;
    recordCheckIn(thought.id, checkIn).then(
      () => {
        finish(RESULTS[checkIn], checkIn === 'done' ? 'happy' : null);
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
      return;
    }
    busy.current = true;
    reschedulePlan(thought.id, fresh).then(
      () => {
        finish(`New time: ${describePlannedTime(fresh, at)}.`, null);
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
      {!result && (
        <section className="d-card check-in rise" aria-labelledby={titleId}>
          <h2 id={titleId} className="check-in-title">
            You planned to come back to:
          </h2>
          <p className="check-in-thought">{thought.text}</p>
          {view === 'asking' ? (
            <div className="check-in-actions">
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  answer('done');
                }}
              >
                Done
              </button>
              <button
                ref={newTimeRef}
                type="button"
                className="btn small"
                onClick={() => {
                  setNow(new Date());
                  setView('picking');
                }}
              >
                New time
              </button>
              <button
                type="button"
                className="btn small"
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
                options={QUICK_PICKS}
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
