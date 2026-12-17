import { useEffect, useRef, type ReactNode } from 'react';
import { Companion, type CompanionMood } from '../../components/Companion';
import { OUTCOMES, type Outcome } from '../../domain/routing';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import '../../styles/flow.css';

interface Props {
  title: string;
  thought?: string;
  children: ReactNode;
  error?: string | null;
  /** The way out this step belongs to: shown as a small coloured label above the title. */
  outcome?: Outcome;
  /** The companion's mood beside the title (Direction D). Omit to show no companion. */
  companion?: CompanionMood;
  className?: string;
  /**
   * For steps with several screens (grounding): when this changes, focus moves to the heading
   * again so keyboard and screen-reader users land on the new screen (WCAG 2.4.3).
   */
  focusKey?: string | number;
}

export function StepLayout({
  title,
  thought,
  children,
  error,
  outcome,
  companion,
  className,
  focusKey,
}: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const lastFocusKey = useRef(focusKey);
  useEffect(() => {
    if (lastFocusKey.current === focusKey) return;
    lastFocusKey.current = focusKey;
    headingRef.current?.focus();
  }, [focusKey, headingRef]);
  return (
    <section
      className={['screen', 'respond', className ?? ''].filter(Boolean).join(' ')}
      aria-labelledby="respond-title"
    >
      <div className="step-head">
        <div className="step-titles">
          {outcome && <p className={`step-kicker kicker-${outcome}`}>{OUTCOMES[outcome].label}</p>}
          <h1 id="respond-title" ref={headingRef} tabIndex={-1}>
            {title}
          </h1>
        </div>
        {companion && <Companion mood={companion} size={64} animated />}
      </div>
      {thought && <blockquote className="thought">{thought}</blockquote>}
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export const SAVE_ERROR = 'Couldn’t save that just now. Please try again, or skip this step.';

/** Moves on without saving anything (UX-25: it skips the step, never the way out). */
export const SKIP_LABEL = 'Skip this step';
