import { useId, useMemo, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { saveResponse } from '../../data/responses';
import {
  buildCalendarFile,
  describePlannedTime,
  isValidPlannedTime,
  QUICK_PICKS,
  quickPickTime,
  toDateTimeLocal,
  type QuickPick,
} from '../../domain/plan';
import { downloadTextFile } from '../../lib/download';
import { SAVE_ERROR, StepLayout } from './StepLayout';

type Pick = QuickPick | 'custom';

const PICKS: readonly { value: Pick; label: string }[] = [
  ...QUICK_PICKS,
  { value: 'custom', label: 'Pick a time' },
];

interface Props {
  thoughtId: number;
  thought: string;
  onDone: () => void;
}

export function PlanStep({ thoughtId, thought, onDone }: Props) {
  const customId = useId();
  const now = useMemo(() => new Date(), []);
  const [pick, setPick] = useState<Pick | null>(null);
  const [custom, setCustom] = useState('');
  const [addToCalendar, setAddToCalendar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plannedFor: number | null =
    pick === null
      ? null
      : pick === 'custom'
        ? custom
          ? new Date(custom).getTime()
          : null
        : quickPickTime(pick, now).getTime();
  const valid = plannedFor !== null && isValidPlannedTime(plannedFor, now.getTime());

  const save = async () => {
    if (plannedFor === null || !valid) return;
    try {
      await saveResponse(thoughtId, { kind: 'plan', plannedFor });
    } catch {
      setError(SAVE_ERROR);
      return;
    }
    if (addToCalendar) {
      const file = buildCalendarFile(
        new Date(plannedFor),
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
    >
      <ChoiceGroup
        legend="When will you come back to this?"
        options={PICKS}
        value={pick}
        onChange={setPick}
      />
      {pick === 'custom' && (
        <>
          <label htmlFor={customId} className="field-label">
            Date and time
          </label>
          <input
            id={customId}
            className="text-input"
            type="datetime-local"
            value={custom}
            min={toDateTimeLocal(now)}
            onChange={(e) => {
              setCustom(e.target.value);
            }}
          />
        </>
      )}
      {plannedFor !== null && (
        <p className={valid ? 'hint' : 'error'} aria-live="polite">
          {valid ? describePlannedTime(plannedFor, now) : 'Choose a time that hasn’t passed yet.'}
        </p>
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
      <div className="actions">
        <button type="button" className="btn" onClick={onDone}>
          Not now
        </button>
        <button type="button" className="btn primary" disabled={!valid} onClick={() => void save()}>
          Save plan
        </button>
      </div>
    </StepLayout>
  );
}
