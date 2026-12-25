import { useState, type ReactNode } from 'react';
import { ActionDock } from '../../components/ActionDock';
import type { CompanionMood } from '../../components/Companion';
import { TouchCompanion } from '../../components/TouchCompanion';
import { OUTCOMES, type Outcome } from '../../domain/routing';
import { useDockWait, useScreenStart } from '../../lib/useScreenStart';
import { useWayOutLight } from '../../lib/wayOutLight';
import '../../styles/flow.css';

export interface StepError {
  message: string;
  /** Counts up, so the same words are announced again when the same thing goes wrong again. */
  attempt: number;
}

interface Props {
  title: string;
  /** The way out this step belongs to: a small coloured label, and the light behind the page. */
  outcome: Outcome;
  thought?: string;
  children: ReactNode;
  /** The buttons that finish the step: one main button first, then any links. */
  actions: ReactNode;
  error?: StepError | null;
  /** The companion's mood beside the title (Direction D). Omit to show no companion. */
  companion?: CompanionMood;
  className?: string;
  /** For steps with several screens (grounding): a new value starts a new screen. */
  screenKey?: string | number;
  /** A new value means the finishing buttons were replaced while the screen stayed. */
  actionsKey?: string | number;
}

/** One layout for every step: title at the top, content in the space, buttons in thumb reach. */
export function StepLayout({
  title,
  outcome,
  thought,
  children,
  actions,
  error,
  companion,
  className,
  screenKey,
  actionsKey,
}: Props) {
  const headingRef = useScreenStart(screenKey);
  useDockWait(headingRef, `${String(screenKey)}/${String(actionsKey)}`);
  useWayOutLight(outcome);
  return (
    <section
      className={['screen', 'respond', className ?? ''].filter(Boolean).join(' ')}
      aria-labelledby="respond-title"
    >
      <div className="step-head">
        {companion && (
          <div className="step-companion">
            <TouchCompanion mood={companion} size={64} />
          </div>
        )}
        <div className="step-titles">
          <p className={`step-kicker kicker-${outcome}`}>{OUTCOMES[outcome].label}</p>
          <h1 id="respond-title" ref={headingRef} tabIndex={-1}>
            {title}
          </h1>
        </div>
      </div>
      <div className="step-body">
        {thought && (
          <blockquote className="thought">
            <p className="thought-text">{thought}</p>
          </blockquote>
        )}
        {children}
      </div>
      <ActionDock>
        {error && (
          <p key={error.attempt} className="error" role="alert">
            {error.message}
          </p>
        )}
        {actions}
      </ActionDock>
    </section>
  );
}

export const SAVE_ERROR = 'Couldn’t save that just now. Please try again, or skip this step.';

/** For screens without "Skip this step": it never points at a button that isn't there. */
export const SAVE_ERROR_NO_SKIP = 'Couldn’t save that just now. Please try again.';

/** A failed save, ready for StepLayout. `fail` again shows it, and announces it, again. */
export function useSaveError(message: string = SAVE_ERROR) {
  const [attempt, setAttempt] = useState(0);
  const error: StepError | null = attempt === 0 ? null : { message, attempt };
  return {
    error,
    fail: () => {
      setAttempt((n) => n + 1);
    },
  };
}

/** Moves on without saving anything (UX-25: it skips the step, never the way out). */
export const SKIP_LABEL = 'Skip this step';

export function SkipStep({ onSkip }: { onSkip: () => void }) {
  return (
    <button type="button" className="btn link" onClick={onSkip}>
      {SKIP_LABEL}
    </button>
  );
}
