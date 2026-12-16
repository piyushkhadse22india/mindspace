import { useId, useState } from 'react';
import { saveResponse } from '../../data/responses';
import { MAX_STEP_LENGTH } from '../../domain/feelings';
import { SAVE_ERROR, StepLayout } from './StepLayout';

interface Props {
  thoughtId: number;
  thought: string;
  onDone: () => void;
}

export function ActStep({ thoughtId, thought, onDone }: Props) {
  const inputId = useId();
  const [step, setStep] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    try {
      await saveResponse(thoughtId, { kind: 'act', step, stepDone: done });
      onDone();
    } catch {
      setError(SAVE_ERROR);
    }
  };

  return (
    <StepLayout
      title="One small step"
      thought={thought}
      error={error}
      outcome="act"
      companion="happy"
    >
      <label htmlFor={inputId} className="field-label">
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
      <div className="actions">
        <button type="button" className="btn" onClick={onDone}>
          Not now
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={step.trim().length === 0}
          onClick={() => void save()}
        >
          Save step
        </button>
      </div>
    </StepLayout>
  );
}
