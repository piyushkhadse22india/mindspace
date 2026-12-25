import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { describedByError, FieldError } from '../../components/FieldError';
import { clearWorryTime, getWorryTime, setWorryTime } from '../../data/settings';
import { buildDailyReminder } from '../../domain/calendar';
import {
  DEFAULT_WORRY_TIME,
  describeWorryTime,
  EARLIEST_WORRY_TIME,
  fromTimeInput,
  isWorryTime,
  LATEST_WORRY_TIME,
  nextWorryTime,
  toTimeInput,
} from '../../domain/worryTime';
import { downloadTextFile } from '../../lib/download';

const OUT_OF_RANGE = `Pick a time from ${describeWorryTime(EARLIEST_WORRY_TIME)} to ${describeWorryTime(LATEST_WORRY_TIME)}.`;

/**
 * What the "Worry time" row in Your data opens (PRD R26): one set time a day for what can wait.
 * Off until the person turns it on, and never a notification: a reminder is theirs to add to their
 * own calendar.
 */
export function WorryTimeSetting() {
  const timeId = useId();
  const hintId = useId();
  const errorId = useId();
  const stored = useLiveQuery(getWorryTime, []);
  // The field while it is being changed; otherwise it shows what is set.
  const [typed, setTyped] = useState<string | null>(null);
  // Counted, so the same mistake twice is announced twice.
  const [error, setError] = useState<{ text: string; attempt: number } | null>(null);
  const attempts = useRef(0);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const busy = useRef(false);
  const fieldRef = useRef<HTMLInputElement>(null);

  if (stored === undefined) return null;
  const on = stored !== null;
  const value = typed ?? toTimeInput(stored ?? DEFAULT_WORRY_TIME);

  const run = async (change: () => Promise<string>) => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setStatus(null);
    try {
      setStatus({ ok: true, text: await change() });
    } catch {
      setStatus({ ok: false, text: 'Couldn’t save that. Please try again.' });
    } finally {
      busy.current = false;
    }
  };

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minutes = fromTimeInput(value);
    if (!isWorryTime(minutes)) {
      attempts.current += 1;
      setStatus(null);
      setError({ text: OUT_OF_RANGE, attempt: attempts.current });
      return;
    }
    void run(async () => {
      const moved = await setWorryTime(minutes);
      setTyped(null);
      const when = describeWorryTime(minutes);
      if (on && minutes === stored) return `Your worry time is ${when}.`;
      const along = moved ? ' What you left for it has moved too.' : '';
      return on
        ? `Your worry time is now ${when}.${along} Your calendar doesn’t change by itself: if you added a reminder, delete the old one there and add it again.`
        : `Worry time is on, every day at ${when}.${along} When you plan a thought, you can leave it for then.`;
    });
  };

  const turnOff = () =>
    run(async () => {
      await clearWorryTime();
      setTyped(null);
      // This button is gone now: focus goes to the field, not to the page (A11Y-2).
      fieldRef.current?.focus();
      return 'Worry time is off. If you added the daily reminder, delete it in your calendar too.';
    });

  const addReminder = () => {
    if (!on) return;
    // The file would hold the time that is set, not the one in the field.
    if (fromTimeInput(value) !== stored) {
      setStatus({ ok: false, text: 'Save the new time first, then add the reminder.' });
      return;
    }
    const now = new Date();
    const uid = `${crypto.randomUUID()}@mindspace`;
    const file = buildDailyReminder(nextWorryTime(stored, now), now, uid);
    const saved = downloadTextFile('mindspace-daily.ics', file, 'text/calendar');
    setStatus(
      saved
        ? { ok: true, text: 'The reminder is a file. Open it to add it to your calendar.' }
        : { ok: false, text: 'This browser can’t save the reminder file.' },
    );
  };

  return (
    <>
      <p id={hintId} className="hint">
        A set time each day for what can wait. Leave a worry for then, and come back to it for about
        15 minutes. Best not right before bed.
      </p>
      <form className="worry-time-form" onSubmit={save} noValidate>
        <label htmlFor={timeId} className="field-label">
          Time
        </label>
        <input
          ref={fieldRef}
          id={timeId}
          className="text-input"
          type="time"
          value={value}
          min={toTimeInput(EARLIEST_WORRY_TIME)}
          max={toTimeInput(LATEST_WORRY_TIME)}
          onChange={(e) => {
            setTyped(e.target.value);
            setError(null);
          }}
          {...describedByError(errorId, error?.text ?? null)}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        />
        <FieldError
          id={errorId}
          message={error?.text ?? null}
          {...(error ? { attempt: error.attempt } : {})}
        />
        <div className="actions">
          {on && (
            <button type="button" className="btn" onClick={() => void turnOff()}>
              Turn off
            </button>
          )}
          <button type="submit" className="btn primary">
            {on ? 'Save' : 'Turn on'}
          </button>
        </div>
      </form>
      {/* Mounted before it has anything to say, so the result is announced (WCAG 4.1.3). */}
      <p className={`${status?.ok === false ? 'error' : 'hint'} live-slot`} role="status">
        {status?.text ?? ''}
      </p>
      {on && (
        <button type="button" className="btn" onClick={addReminder}>
          Add a daily reminder to my calendar
        </button>
      )}
    </>
  );
}
