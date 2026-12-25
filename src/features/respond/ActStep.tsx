import { useId, useRef, useState } from 'react';
import { saveResponse } from '../../data/responses';
import { MAX_STEP_LENGTH } from '../../domain/feelings';
import { SkipStep, StepLayout, useSaveError } from './StepLayout';

interface Props {
  thoughtId: number;
  thought: string;
  onDone: () => void;
  onSkip: () => void;
}

export function ActStep({ thoughtId, thought, onDone, onSkip }: Props) {
  const inputId = useId();
  const [step, setStep] = useState('');
  const [done, setDone] = useState(false);
  const { error, fail } = useSaveError();
  // A double tap saves once and moves on once (QA-2).
  const busy = useRef(false);

  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await saveResponse(thoughtId, { kind: 'act', step, stepDone: done });
      onDone();
    } catch {
      busy.current = false;
      fail();
    }
  };

  return (
    <StepLayout
      title="One small step"
      thought={thought}
      error={error}
      outcome="act"
      companion="happy"
      actions={
        <>
          <button
            type="button"
            className="btn primary"
            disabled={step.trim().length === 0}
            onClick={() => void save()}
          >
            Save my step
          </button>
          <SkipStep onSkip={onSkip} />
        </>
      }
    >
      <div className="step-ask">
        <label htmlFor={inputId} className="step-question">
          What&rsquo;s one small step you could take in the next two minutes?
        </label>
        <input
          id={inputId}
          className="text-input"
          type="text"
          value={step}
          maxLength={MAX_STEP_LENGTH}
          placeholder="e.g. Open the file and write the title"
          autoComplete="off"
          onChange={(e) => {
            setStep(e.target.value);
          }}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={done}
            onChange={(e) => {
              setDone(e.target.checked);
            }}
          />
          <span>I&rsquo;ve already done it</span>
        </label>
      </div>
    </StepLayout>
  );
}
