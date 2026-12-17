import { useId, useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { Companion } from '../../components/Companion';
import { saveResponse } from '../../data/responses';
import { breathingState } from '../../domain/breathing';
import { FEELINGS, type Feeling } from '../../domain/feelings';
import { useElapsed } from '../../lib/useElapsed';
import { Grounding } from './Grounding';
import { SAVE_ERROR, SKIP_LABEL, StepLayout } from './StepLayout';
import './soothe.css';

const FEELING_OPTIONS = FEELINGS.map((f) => ({
  value: f,
  label: f.charAt(0).toUpperCase() + f.slice(1),
}));

interface Props {
  thoughtId: number;
  thought: string;
  onDone: () => void;
  onSkip: () => void;
}

type Stage = 'feeling' | 'breathing' | 'grounding';

/**
 * Soothe: name the feeling (optional), then one of two equal ways to settle: a minute of paced
 * breathing, or 5-4-3-2-1 grounding (F3). Finishing or stopping either one saves the response.
 */
export function SootheStep({ thoughtId, thought, onDone, onSkip }: Props) {
  const [stage, setStage] = useState<Stage>('feeling');
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ids = useId();
  // A double tap on Stop, Done or Continue saves once and moves on once (QA-2).
  const busy = useRef(false);

  const finish = async (result: { breathed: boolean | null; grounded: boolean | null }) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await saveResponse(thoughtId, { kind: 'soothe', feeling, ...result });
      onDone();
    } catch {
      busy.current = false;
      setError(SAVE_ERROR);
    }
  };

  if (stage === 'breathing') {
    return (
      <Breathing error={error} onFinish={(breathed) => void finish({ breathed, grounded: null })} />
    );
  }
  if (stage === 'grounding') {
    return (
      <Grounding error={error} onFinish={(grounded) => void finish({ breathed: null, grounded })} />
    );
  }

  return (
    <StepLayout
      title="Name it, then settle"
      thought={thought}
      error={error}
      outcome="soothe"
      companion="calm"
      className="soothe-feelings"
    >
      <ChoiceGroup
        legend="What are you feeling?"
        options={FEELING_OPTIONS}
        value={feeling}
        onChange={setFeeling}
        columns={3}
      />
      {/* Two equal choices: same size, same colour, neither is the default. */}
      <div className="settle" role="group" aria-labelledby={`${ids}-q`}>
        <p id={`${ids}-q`} className="settle-q">
          Naming it is optional. Then choose one:
        </p>
        <button
          type="button"
          className="btn settle-choice"
          aria-describedby={`${ids}-breathe`}
          onClick={() => {
            setStage('breathing');
          }}
        >
          <strong>Breathe for a minute</strong>
          <span id={`${ids}-breathe`} aria-hidden="true">
            Slow breaths: in for 4, out for 6.
          </span>
        </button>
        <button
          type="button"
          className="btn settle-choice"
          aria-describedby={`${ids}-ground`}
          onClick={() => {
            setStage('grounding');
          }}
        >
          <strong>Ground yourself</strong>
          <span id={`${ids}-ground`} aria-hidden="true">
            Notice what&rsquo;s around you, 5 to 1.
          </span>
        </button>
      </div>
      <div className="actions step-actions">
        <button type="button" className="btn" onClick={onSkip}>
          {SKIP_LABEL}
        </button>
      </div>
    </StepLayout>
  );
}

function Breathing({
  error,
  onFinish,
}: {
  error: string | null;
  onFinish: (breathed: boolean) => void;
}) {
  const elapsed = useElapsed();
  const { phase, totalSecondsLeft } = breathingState(elapsed);
  const done = phase === 'done';

  return (
    <StepLayout title="Breathe along" error={error} outcome="soothe" className="breathing">
      {/* The companion is the guide: it grows on the in-breath and settles on the out-breath. */}
      <div className="breath-stage" aria-hidden="true" data-phase={phase}>
        <div className={`breath-glow ${phase}`} />
        <div className={`breath-companion ${phase}`}>
          <Companion mood="calm" size={140} halo={false} />
        </div>
      </div>
      <p className="breath-cue" aria-live="polite">
        {done ? 'That’s a minute.' : phase === 'in' ? 'Breathe in' : 'Breathe out'}
      </p>
      {!done && <p className="hint">{totalSecondsLeft} seconds left</p>}
      <p className="fine">Breathe gently. Stop if you feel dizzy.</p>
      <div className="actions step-actions">
        {done ? (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              onFinish(true);
            }}
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() => {
              onFinish(false);
            }}
          >
            Stop
          </button>
        )}
      </div>
    </StepLayout>
  );
}
