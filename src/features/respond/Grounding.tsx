import { useId, useReducer, type MouseEvent } from 'react';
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
import { useDoubleTapGuard } from '../../lib/useScreenStart';
import { StepLayout, type StepError } from './StepLayout';
import './soothe.css';

interface Props {
  error: StepError | null;
  /** The last sense is done: true if they noticed anything, false if they skipped all five. */
  onFinish: (grounded: boolean) => void;
  onStop: () => void;
}

/**
 * 5-4-3-2-1 grounding (F3): one sense per screen, counting down. No timers and no typing: the
 * dots are an optional way to count, and every screen has Next, Skip this one and Stop. Focus
 * moves to each step's heading, and a polite live region says which step it is.
 */
export function Grounding({ error, onFinish, onStop }: Props) {
  const [state, dispatch] = useReducer(groundingReducer, undefined, initialGrounding);
  const dotsLabel = useId();
  const isSecondTap = useDoubleTapGuard();
  // The reducer never shows a finished state: the last Next or Skip hands over to onFinish and
  // keeps the last step on screen, so a failed save can be tried again from where it was.
  const step = GROUNDING_STEPS[Math.min(state.index, GROUNDING_STEP_COUNT - 1)];
  if (!step) return null;
  const last = state.index === GROUNDING_STEP_COUNT - 1;

  const advance = (type: 'next' | 'skip', event: MouseEvent) => {
    if (isSecondTap(event)) return;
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
      screenKey={state.index}
      actions={
        <>
          <button
            type="button"
            className="btn primary"
            onClick={(event) => {
              advance('next', event);
            }}
          >
            {last ? 'Done' : 'Next'}
          </button>
          <div className="dock-links">
            <button
              type="button"
              className="btn link"
              onClick={(event) => {
                advance('skip', event);
              }}
            >
              Skip this one
            </button>
            <button type="button" className="btn link" onClick={onStop}>
              Stop
            </button>
          </div>
        </>
      }
    >
      <p className="hint ground-progress" aria-live="polite" aria-atomic="true">
        {groundingProgress(state.index)}
      </p>
      <div className="ground-focus">
        <p className="ground-number" aria-hidden="true">
          {step.count}
        </p>
        <p className="calm ground-guide">{step.guide}</p>
      </div>
      <div className="ground-count">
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
      </div>
    </StepLayout>
  );
}
