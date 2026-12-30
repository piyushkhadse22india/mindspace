import { useId, useRef, useState } from 'react';
import { keepStepWords, saveResponse } from '../../data/responses';
import { saveWords } from './saveWords';
import { SkipStep, StepLayout, useSaveError } from './StepLayout';
import { isTooLong, TooLong } from './TooLong';
import { useKeepAsTyped } from './useKeepAsTyped';

interface Props {
  thoughtId: number;
  thought: string;
  /** They can change only a part of it ("A little"): the step is about that part (PRD R30). */
  partly: boolean;
  /** What is in the box, kept in the flow so that Help now and Back find it again. */
  words: string;
  onWords: (words: string) => void;
  /** What was kept of it when the step opened. */
  stored: string;
  onDone: () => void;
  onSkip: () => void;
  /** The step's words call for the safety question (H-30). */
  onSafetyQuestion: () => void;
}

export function ActStep({
  thoughtId,
  thought,
  partly,
  words: step,
  onWords,
  stored,
  onDone,
  onSkip,
  onSafetyQuestion,
}: Props) {
  const inputId = useId();
  const longId = useId();
  const [done, setDone] = useState(false);
  const { error, fail } = useSaveError();
  useKeepAsTyped(thoughtId, step, keepStepWords, stored);
  // A double tap saves once and moves on once (QA-2).
  const busy = useRef(false);

  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const goOn = await saveWords(
        step,
        () => saveResponse(thoughtId, { kind: 'act', step, stepDone: done }),
        onSafetyQuestion,
      );
      if (goOn) onDone();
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
            disabled={step.trim().length === 0 || isTooLong(step)}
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
          {partly
            ? 'Which part is yours? One small step on it, in the next two minutes:'
            : 'What’s one small step you could take in the next two minutes?'}
        </label>
        <input
          id={inputId}
          className="text-input"
          type="text"
          value={step}
          aria-invalid={isTooLong(step)}
          aria-describedby={longId}
          placeholder="e.g. Open the file and write the title"
          autoComplete="off"
          onChange={(e) => {
            onWords(e.target.value);
          }}
        />
        <TooLong id={longId} words={step} />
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
