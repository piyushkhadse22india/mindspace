import { useEffect, useRef } from 'react';
import { Companion } from '../../components/Companion';
import { useCompanionWears } from '../../components/useCompanionTouch';
import {
  breathingProgress,
  breathingProgressByBreath,
  breathingState,
} from '../../domain/breathing';
import { prefersReducedMotion } from '../../lib/motion';
import { useElapsed } from '../../lib/useElapsed';
import { StepLayout, type StepError } from './StepLayout';
import './soothe.css';

interface Props {
  error: StepError | null;
  /** The full minute has passed. */
  onMinute: () => void;
  onContinue: () => void;
  onStop: () => void;
}

/**
 * A minute of paced breathing. The companion is the guide: it grows on the in-breath and settles
 * on the out-breath, so here it is a drawing, not something to touch. A thin ring fills instead
 * of a countdown; with reduced motion it moves on only once per breath.
 */
export function Breathing({ error, onMinute, onContinue, onStop }: Props) {
  const elapsed = useElapsed();
  const wears = useCompanionWears();
  const { phase } = breathingState(elapsed);
  const done = phase === 'done';
  const byBreath = breathingProgressByBreath(elapsed);
  const progress = prefersReducedMotion() ? byBreath : breathingProgress(elapsed);

  const minuteOver = useRef(false);
  useEffect(() => {
    if (!done || minuteOver.current) return;
    minuteOver.current = true;
    onMinute();
  }, [done, onMinute]);

  return (
    <StepLayout
      title="Breathe along"
      error={error}
      outcome="soothe"
      className="breathing"
      actionsKey={done ? 'done' : 'breathing'}
      actions={
        done ? (
          <button type="button" className="btn primary" onClick={onContinue}>
            Continue
          </button>
        ) : (
          <button type="button" className="btn step-stop" onClick={onStop}>
            Stop
          </button>
        )
      }
    >
      <div className="breath-stage" data-phase={phase}>
        <div className={`breath-glow ${phase}`} aria-hidden="true" />
        <div
          className="breath-progress"
          role="progressbar"
          aria-label="The minute"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(byBreath * 100)}
        >
          <svg className="breath-ring" viewBox="0 0 320 320" aria-hidden="true" focusable="false">
            <circle className="breath-ring-track" cx="160" cy="160" r="156" />
            <circle
              className="breath-ring-fill"
              cx="160"
              cy="160"
              r="156"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - progress}
            />
          </svg>
        </div>
        <div className={`breath-companion ${phase}`} aria-hidden="true">
          <Companion mood="calm" size={200} halo={false} wears={wears} />
        </div>
      </div>
      <p className="breath-cue" aria-live="polite">
        {done ? 'That’s a minute.' : phase === 'in' ? 'Breathe in' : 'Breathe out'}
      </p>
      <p className="fine">Breathe gently. Stop if you feel dizzy.</p>
    </StepLayout>
  );
}
