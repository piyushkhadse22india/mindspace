import { Fragment, useId, useRef, useState } from 'react';
import { TouchCompanion } from '../../components/TouchCompanion';
import { saveResponse } from '../../data/responses';
import { FEELINGS, type Feeling } from '../../domain/feelings';
import {
  hasSootheResult,
  sootheResult,
  startExercise,
  type SoothePlace,
  type SootheStage,
} from '../../domain/soothe';
import { tap } from '../../lib/haptics';
import { Breathing } from './Breathing';
import { Grounding } from './Grounding';
import { SAVE_ERROR, SAVE_ERROR_NO_SKIP, SkipStep, StepLayout, type StepError } from './StepLayout';
import './soothe.css';

const capitalised = (f: Feeling) => f.charAt(0).toUpperCase() + f.slice(1);

interface Props {
  thoughtId: number;
  thought: string;
  /** Kept in the flow, so the browser's Back and Help now know where the person is. */
  place: SoothePlace;
  onPlace: (place: SoothePlace) => void;
  onDone: () => void;
  onSkip: () => void;
}

/**
 * Soothe in two small screens: name the feeling (optional, one tap), then one of two equal ways to
 * settle: a minute of paced breathing, or 5-4-3-2-1 grounding (F3). Finishing either one saves and
 * moves on; stopping comes back to the two choices, where the person can finish or skip.
 */
export function SootheStep({ thoughtId, thought, place, onPlace, onDone, onSkip }: Props) {
  const [failure, setFailure] = useState({ stage: place.stage, attempt: 0 });
  // A double tap saves once and moves on once (QA-2).
  const busy = useRef(false);

  const go = (next: SoothePlace) => {
    setFailure({ stage: next.stage, attempt: 0 });
    onPlace(next);
  };
  const finish = async (result: SoothePlace) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await saveResponse(thoughtId, { kind: 'soothe', ...sootheResult(result) });
      onDone();
    } catch {
      busy.current = false;
      setFailure((f) => ({ stage: place.stage, attempt: f.attempt + 1 }));
    }
  };
  const errorOn = (stage: SootheStage, message: string): StepError | null =>
    failure.stage === stage && failure.attempt > 0 ? { message, attempt: failure.attempt } : null;
  const stop = () => {
    go({ ...place, stage: 'settle' });
  };

  switch (place.stage) {
    case 'feeling':
      return (
        <FeelingScreen
          thought={thought}
          chosen={place.feeling}
          onChoose={(feeling) => {
            go({ ...place, stage: 'settle', feeling });
          }}
          onSkip={onSkip}
        />
      );
    case 'settle':
      return (
        <SettleScreen
          place={place}
          error={errorOn('settle', SAVE_ERROR)}
          onStart={(exercise) => {
            go(startExercise(place, exercise));
          }}
          onFinish={() => void finish(place)}
          onSkip={onSkip}
        />
      );
    case 'breathing':
      return (
        <Breathing
          error={errorOn('breathing', SAVE_ERROR_NO_SKIP)}
          onMinute={() => {
            onPlace({ ...place, breathed: true });
          }}
          onContinue={() => void finish({ ...place, breathed: true })}
          onStop={stop}
        />
      );
    case 'grounding':
      return (
        <Grounding
          error={errorOn('grounding', SAVE_ERROR_NO_SKIP)}
          onFinish={(grounded) => void finish({ ...place, grounded })}
          onStop={stop}
        />
      );
  }
}

interface FeelingProps {
  thought: string;
  chosen: Feeling | null;
  /** null: "Not sure". */
  onChoose: (feeling: Feeling | null) => void;
  onSkip: () => void;
}

/** One tap moves on, so these are buttons: a radio would jump away while arrowing through it. */
function FeelingScreen({ thought, chosen, onChoose, onSkip }: FeelingProps) {
  return (
    <StepLayout
      title="What are you feeling?"
      thought={thought}
      outcome="soothe"
      companion="calm"
      className="soothe-feelings"
      actions={<SkipStep onSkip={onSkip} />}
    >
      <div className="feelings" role="group" aria-labelledby="respond-title">
        {FEELINGS.map((f) => (
          <button
            key={f}
            type="button"
            className="btn feeling"
            aria-pressed={chosen === f}
            onClick={() => {
              tap();
              onChoose(f);
            }}
          >
            {capitalised(f)}
          </button>
        ))}
        <button
          type="button"
          className="btn feeling unsure"
          onClick={() => {
            tap();
            onChoose(null);
          }}
        >
          Not sure
        </button>
      </div>
    </StepLayout>
  );
}

interface SettleProps {
  place: SoothePlace;
  error: StepError | null;
  onStart: (exercise: 'breathing' | 'grounding') => void;
  onFinish: () => void;
  onSkip: () => void;
}

/** Two equal choices: same size, same colour, neither is the default. */
function SettleScreen({ place, error, onStart, onFinish, onSkip }: SettleProps) {
  const ids = useId();
  const tried = place.breathed !== null || place.grounded !== null;
  return (
    <StepLayout
      title="Now let your body settle"
      error={error}
      outcome="soothe"
      className="soothe-settle"
      actions={
        // One way on, never two that look the same: "Finish here" keeps what was done or named.
        hasSootheResult(place) ? (
          <button type="button" className={tried ? 'btn primary' : 'btn'} onClick={onFinish}>
            Finish here
          </button>
        ) : (
          <SkipStep onSkip={onSkip} />
        )
      }
    >
      <div className="settle-companion">
        <TouchCompanion mood="calm" size={120} />
      </div>
      <p id={`${ids}-q`} className="settle-q">
        {place.feeling ? `Feeling ${place.feeling}. ` : ''}Pick whichever sounds easier.
      </p>
      <div className="settle" role="group" aria-labelledby={`${ids}-q`}>
        <button
          type="button"
          className="btn settle-choice"
          aria-describedby={`${ids}-breathe`}
          onClick={() => {
            onStart('breathing');
          }}
        >
          <BreatheArt />
          <span className="settle-words">
            <strong>Breathe for a minute</strong>
            <span id={`${ids}-breathe`} aria-hidden="true">
              <Phrases of={['Slow breaths:', 'in for 4,', 'out for 6.']} />
            </span>
          </span>
        </button>
        <button
          type="button"
          className="btn settle-choice"
          aria-describedby={`${ids}-ground`}
          onClick={() => {
            onStart('grounding');
          }}
        >
          <NoticeArt />
          <span className="settle-words">
            <strong>Notice what&rsquo;s around you</strong>
            <span id={`${ids}-ground`} aria-hidden="true">
              <Phrases of={['5 things you see,', '4 you feel,', '3 you hear…']} />
            </span>
          </span>
        </button>
      </div>
    </StepLayout>
  );
}

/** A hint that only breaks between its parts, never inside "4 you feel". */
function Phrases({ of }: { of: readonly string[] }) {
  return of.map((phrase, i) => (
    <Fragment key={phrase}>
      {i > 0 && ' '}
      <span className="phrase">{phrase}</span>
    </Fragment>
  ));
}

/** Rings opening outwards, like a breath. */
function BreatheArt() {
  return (
    <svg className="settle-art" viewBox="0 0 72 72" aria-hidden="true" focusable="false">
      <circle className="art-ground" cx="36" cy="36" r="36" />
      <g className="art-line" fill="none" strokeWidth="2.5">
        <circle cx="36" cy="36" r="26" opacity="0.35" />
        <circle cx="36" cy="36" r="19" opacity="0.65" />
      </g>
      <circle className="art-fill" cx="36" cy="36" r="12" />
    </svg>
  );
}

/** An open eye: looking around the room. */
function NoticeArt() {
  return (
    <svg className="settle-art" viewBox="0 0 72 72" aria-hidden="true" focusable="false">
      <circle className="art-ground" cx="36" cy="36" r="36" />
      <path
        d="M12 36c6.5-10 14.5-15 24-15s17.5 5 24 15c-6.5 10-14.5 15-24 15s-17.5-5-24-15z"
        className="art-line"
        fill="none"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle className="art-fill" cx="36" cy="36" r="9.5" />
      <circle className="art-ground" cx="39.5" cy="32.5" r="3" />
    </svg>
  );
}
