import { useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { Companion } from '../../components/Companion';
import { saveResponse } from '../../data/responses';
import { breathingState } from '../../domain/breathing';
import { FEELINGS, type Feeling } from '../../domain/feelings';
import { useElapsed } from '../../lib/useElapsed';
import { SAVE_ERROR, SKIP_LABEL, StepLayout } from './StepLayout';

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

export function SootheStep({ thoughtId, thought, onDone, onSkip }: Props) {
  const [stage, setStage] = useState<'feeling' | 'breathing'>('feeling');
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A double tap on Stop or Continue saves once and moves on once (QA-2).
  const busy = useRef(false);

  const finish = async (breathed: boolean) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await saveResponse(thoughtId, { kind: 'soothe', feeling, breathed });
      onDone();
    } catch {
      busy.current = false;
      setError(SAVE_ERROR);
    }
  };

  if (stage === 'breathing') {
    return <Breathing error={error} onFinish={(b) => void finish(b)} />;
  }

  return (
    <StepLayout
      title="Name it, then breathe"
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
      <div className="actions step-actions">
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            setStage('breathing');
          }}
        >
          {feeling ? 'Breathe for a minute' : 'Skip to breathing'}
        </button>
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
