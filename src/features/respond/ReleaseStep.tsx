import { useCallback, useEffect, useRef, useState } from 'react';
import { Companion } from '../../components/Companion';
import { GlowBackdrop } from '../../components/GlowBackdrop';
import { saveResponse } from '../../data/responses';
import { prefersReducedMotion } from '../../lib/motion';
import { SAVE_ERROR, StepLayout } from './StepLayout';

interface Props {
  thoughtId: number;
  thought: string;
  onDone: () => void;
}

/** How long the leaf drifts before the flow moves on (shorter when motion is reduced). */
export const DRIFT_MS = 2200;
export const DRIFT_REDUCED_MS = 900;

/**
 * Release (Direction D): the thought rides a leaf on a night stream, and "Let it rest" lets the
 * stream carry it off: a picture of decentering ("leaves on a stream"). The companion watches
 * calmly from the bank. Saving happens first; the drift is only the goodbye.
 */
export function ReleaseStep({ thoughtId, thought, onDone }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [released, setReleased] = useState(false);
  // Continue and the drift timer must never both move on.
  const finished = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  }, [onDone]);

  const release = async () => {
    try {
      await saveResponse(thoughtId, { kind: 'release' });
      setReleased(true);
    } catch {
      setError(SAVE_ERROR);
    }
  };

  // After the leaf has drifted off, carry on as before.
  useEffect(() => {
    if (!released) return;
    const timer = setTimeout(finish, prefersReducedMotion() ? DRIFT_REDUCED_MS : DRIFT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [released, finish]);

  return (
    <StepLayout title="Put it on a leaf" error={error} outcome="release" className="release">
      <GlowBackdrop tone="lilac" />
      <p className="calm">I&rsquo;m noticing the thought that&hellip;</p>
      <p className="hint">Watch it drift downstream. You don&rsquo;t have to follow it.</p>

      <div className="stream" data-released={released ? 'true' : 'false'}>
        <svg
          className="stream-water"
          viewBox="0 0 520 330"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 130c40-14 80-14 120 0s80 14 120 0 80-14 120 0 80 14 120 0 40-14 40-14v200H0z"
            fill="#17384f"
          />
          <path
            d="M0 185c40-12 80-12 120 0s80 12 120 0 80-12 120 0 80 12 120 0 40-12 40-12v145H0z"
            fill="#1b4560"
          />
          <path
            d="M40 230c30-6 60-6 90 0M270 262c30-6 60-6 90 0M150 292c24-5 48-5 72 0"
            fill="none"
            stroke="#ffd48a"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.45"
          />
        </svg>
        <div className="stream-bank">
          <Companion mood="calm" size={72} />
        </div>
        <div className={released ? 'leaf away' : 'leaf'}>
          <div className="leaf-bob">
            <svg className="leaf-shape" viewBox="0 0 280 150" aria-hidden="true">
              <path d="M10 80C40 18 150 0 270 40C230 120 120 150 10 80z" fill="#7fc98a" />
              <path
                d="M24 88C100 116 190 112 236 96"
                fill="none"
                stroke="#5aa868"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
            <blockquote className="leaf-text">{thought}</blockquote>
          </div>
        </div>
      </div>

      <div aria-live="polite">
        {released && (
          <div className="released rise">
            <p className="released-title">Off it goes.</p>
            <p className="hint">It was a thought, not a fact. It can drift by.</p>
          </div>
        )}
      </div>

      <div className="actions">
        {released ? (
          <button type="button" className="btn primary" onClick={finish}>
            Continue
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={onDone}>
              Not now
            </button>
            <button type="button" className="btn release-btn" onClick={() => void release()}>
              Let it rest
            </button>
          </>
        )}
      </div>
    </StepLayout>
  );
}
