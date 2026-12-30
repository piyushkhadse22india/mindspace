import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { keepStepWords, saveResponse } from '../../data/responses';
import { getWorryTime } from '../../data/settings';
import { buildCalendarFile } from '../../domain/calendar';
import {
  describePlannedTime,
  isValidPlannedTime,
  quickPicks,
  quickPickTime,
  toDateTimeLocal,
  type QuickPick,
  type QuickPickOption,
} from '../../domain/plan';
import { downloadTextFile } from '../../lib/download';
import { intoView } from '../../lib/intoView';
import { saveWords } from './saveWords';
import { SkipStep, StepLayout, useSaveError } from './StepLayout';
import { isTooLong, TooLong } from './TooLong';
import { useKeepAsTyped } from './useKeepAsTyped';

type Pick = QuickPick | 'custom';

const picksAt = (
  now: Date,
  worryTime: number | null,
): readonly (Omit<QuickPickOption, 'value'> & { value: Pick })[] => [
  ...quickPicks(now, worryTime),
  { value: 'custom', label: 'Pick a time' },
];

interface Props {
  thoughtId: number;
  thought: string;
  /** They can change only a part of it ("A little"): the plan is about that part (PRD R30). */
  partly: boolean;
  /** The first step in the box, kept in the flow so that Help now and Back find it again. */
  words: string;
  onWords: (words: string) => void;
  /** What was kept of it when the step opened. */
  stored: string;
  onDone: () => void;
  onSkip: () => void;
  /** The first step's words call for the safety question (H-30). */
  onSafetyQuestion: () => void;
}

const PASSED = 'Choose a time that hasn’t passed yet.';
const TOO_FAR = 'Choose a time before the year 2100.';

/** The planned time for a pick, from a given moment. */
function timeFor(
  pick: Pick | null,
  custom: string,
  now: Date,
  worryTime: number | null,
): number | null {
  if (pick === null) return null;
  if (pick === 'custom') return custom ? new Date(custom).getTime() : null;
  return quickPickTime(pick, now, worryTime)?.getTime() ?? null;
}

export function PlanStep({
  thoughtId,
  thought,
  partly,
  words: first,
  onWords,
  stored,
  onDone,
  onSkip,
  onSafetyQuestion,
}: Props) {
  const customId = useId();
  const messageId = useId();
  const firstId = useId();
  const longId = useId();
  // Quick picks are worked out from this moment; refreshed if Save comes after it has moved on.
  const [now, setNow] = useState(() => new Date());
  const [pick, setPick] = useState<Pick | null>(null);
  const [custom, setCustom] = useState('');
  // Offered first to people who have set one (PRD R26).
  const worryTime = useLiveQuery(() => getWorryTime().catch(() => null), []) ?? null;
  const [addToCalendar, setAddToCalendar] = useState(false);
  const { error, fail } = useSaveError();
  useKeepAsTyped(thoughtId, first, keepStepWords, stored);
  const customRef = useRef<HTMLInputElement>(null);
  const firstRef = useRef<HTMLDivElement>(null);
  // A double tap saves once and moves on once (QA-2).
  const busy = useRef(false);

  const plannedFor = timeFor(pick, custom, now, worryTime);
  const valid = plannedFor !== null && isValidPlannedTime(plannedFor, now.getTime());
  // Worry time is for sitting with it, not for a task: no first step is asked for there.
  // Once there are words in it, it stays: they are never dropped unseen, or past the safety check.
  const asksFirst = (valid && pick !== 'worry-time') || first.trim().length > 0;
  const canSave = valid && !isTooLong(first);

  // "Pick a time" opens its field below the tiles: on a short phone, bring it above the buttons.
  useEffect(() => {
    if (pick === 'custom') intoView(customRef.current);
  }, [pick]);
  // The same for the first step: hidden behind the buttons, nobody would know that it is there.
  useEffect(() => {
    if (asksFirst) intoView(firstRef.current);
  }, [asksFirst]);

  const save = async () => {
    if (busy.current || plannedFor === null || !canSave) return;
    // The screen may have been open a while (QA-15). If the time has passed, or a quick pick now
    // means another time, show the new state instead of saving a time the person didn't see.
    const at = new Date();
    const fresh = timeFor(pick, custom, at, worryTime);
    if (fresh !== plannedFor || !isValidPlannedTime(fresh, at.getTime())) {
      setNow(at);
      return;
    }
    busy.current = true;
    try {
      const goOn = await saveWords(
        first,
        () =>
          saveResponse(thoughtId, {
            kind: 'plan',
            plannedFor: fresh,
            forWorryTime: pick === 'worry-time',
            step: first,
          }),
        onSafetyQuestion,
      );
      if (!goOn) return;
    } catch {
      busy.current = false;
      fail();
      return;
    }
    if (addToCalendar) {
      const file = buildCalendarFile(
        new Date(fresh),
        new Date(),
        `${crypto.randomUUID()}@mindspace`,
      );
      downloadTextFile('mindspace-plan.ics', file, 'text/calendar');
    }
    onDone();
  };

  return (
    <StepLayout
      title="Park it with a time"
      thought={thought}
      error={error}
      outcome="plan"
      companion="curious"
      actions={
        <>
          <button
            type="button"
            className="btn primary"
            disabled={!canSave}
            aria-describedby={messageId}
            onClick={() => void save()}
          >
            Save my plan
          </button>
          <SkipStep onSkip={onSkip} />
        </>
      }
    >
      <div className="step-ask">
        <ChoiceGroup
          legend={
            partly
              ? 'When will you come back to your part of this?'
              : 'When will you come back to this?'
          }
          options={picksAt(now, worryTime)}
          value={pick}
          onChange={setPick}
        />
        {pick === 'custom' && (
          <div className="custom-time">
            <label htmlFor={customId} className="field-label">
              Date and time
            </label>
            <input
              ref={customRef}
              id={customId}
              className="text-input"
              type="datetime-local"
              value={custom}
              min={toDateTimeLocal(now)}
              max="2099-12-31T23:59"
              aria-invalid={plannedFor !== null && !valid}
              aria-describedby={messageId}
              onChange={(e) => {
                setCustom(e.target.value);
              }}
            />
          </div>
        )}
        {/* Always mounted, so a new message is announced (A11Y-7). */}
        <p
          id={messageId}
          className={plannedFor !== null && !valid ? 'error' : 'planned-time'}
          aria-live="polite"
        >
          {plannedFor === null
            ? ''
            : valid
              ? describePlannedTime(plannedFor, now)
              : plannedFor < now.getTime()
                ? PASSED
                : TOO_FAR}
        </p>
        {asksFirst && (
          <div className="first-step" ref={firstRef}>
            <label htmlFor={firstId} className="field-label">
              When it’s time, I’ll start with&hellip; <span className="hint">(optional)</span>
            </label>
            <input
              id={firstId}
              className="text-input"
              type="text"
              value={first}
              aria-invalid={isTooLong(first)}
              aria-describedby={longId}
              placeholder="e.g. opening the letter"
              autoComplete="off"
              onChange={(e) => {
                onWords(e.target.value);
              }}
            />
            <TooLong id={longId} words={first} />
          </div>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={addToCalendar}
            onChange={(e) => {
              setAddToCalendar(e.target.checked);
            }}
          />
          <span>Also add it to my calendar (the thought itself stays here)</span>
        </label>
      </div>
    </StepLayout>
  );
}
