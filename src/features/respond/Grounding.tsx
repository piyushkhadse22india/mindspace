import { useId, useReducer } from 'react';
import {
  GROUNDING_STEP_COUNT,
  GROUNDING_STEPS,
  groundedResult,
  groundingProgress,
  groundingReducer,
  initialGrounding,
  isGroundingFinished,
} from '../../domain/grounding';
import { tap } from '../../lib/haptics';
import { StepLayout } from './StepLayout';
import './soothe.css';

interface Props {
  error: string | null;
  /** Called once the person finishes (true if they noticed anything) or stops (false). */
  onFinish: (grounded: boolean) => void;
}

/**
 * 5-4-3-2-1 grounding (F3): one sense per screen, counting down. No timers and no typing: the
 * dots are an optional way to count, and every screen has Next, Skip this one and Stop. Focus
 * moves to each step's heading, and a polite live region says which step it is.
 */
export function Grounding({ error, onFinish }: Props) {
  const [state, dispatch] = useReducer(groundingReducer, undefined, initialGrounding);
  const dotsLabel = useId();
  // The reducer never shows a finished state: the last Next or Skip hands over to onFinish and
  // keeps the last step on screen, so a failed save can be tried again from where it was.
  const step = GROUNDING_STEPS[Math.min(state.index, GROUNDING_STEP_COUNT - 1)];
  if (!step) return null;
  const last = state.index === GROUNDING_STEP_COUNT - 1;

  const advance = (type: 'next' | 'skip') => {
    const next = groundingReducer(state, { type });
    if (isGroundingFinished(next)) {
      onFinish(groundedResult(next, false));
      return;
    }
    dispatch({ type });
  };

  return (
    <StepLayout
      title={step.title}
      error={error}
      outcome="soothe"
      companion="calm"
      className="grounding"
      focusKey={state.index}
    >
      <p className="hint ground-progress" aria-live="polite" aria-atomic="true">
        {groundingProgress(state.index)}
      </p>
      <p className="ground-number" aria-hidden="true">
        {step.count}
      </p>
      <p className="calm ground-guide">{step.guide}</p>

      <p id={dotsLabel} className="hint ground-dots-label">
        Tap a dot for each one you notice, if it helps.
      </p>
      <div className="ground-dots" role="group" aria-labelledby={dotsLabel}>
        {state.marked.map((on, i) => (
          <button
            // The dots are fixed per step and only toggle, so the position is a stable key.
            key={`${step.sense}-${String(i)}`}
            type="button"
            className="ground-dot"
            aria-pressed={on}
            aria-label={`Thing ${String(i + 1)}`}
            onClick={() => {
              tap();
              dispatch({ type: 'toggle', dot: i });
            }}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="actions step-actions">
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            advance('next');
          }}
        >
          {last ? 'Done' : 'Next'}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            advance('skip');
          }}
        >
          Skip this one
        </button>
        <button
          type="button"
          className="btn link ground-stop"
          onClick={() => {
            onFinish(false);
          }}
        >
          Stop
        </button>
      </div>
    </StepLayout>
  );
}
