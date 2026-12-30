import { useEffect, useRef, useState } from 'react';
import { TouchCompanion } from '../../components/TouchCompanion';
import { saveKindWords, saveResponse } from '../../data/responses';
import { normaliseDumpText } from '../../domain/dump';
import type { ReleasePlace } from '../../domain/release';
import { needsSafetyCheck } from '../../domain/safety';
import { prefersReducedMotion } from '../../lib/motion';
import { PretendMine } from './PretendMine';
import { saveWords } from './saveWords';
import { SkipStep, StepLayout, useSaveError, type StepError } from './StepLayout';

/** How long the leaf takes to leave. Mirrors `.leaf` and the companion's eyes in flow.css. */
const DRIFT_MS = 2_200;

interface Props {
  thoughtId: number;
  thought: string;
  /** What they would tell a friend about it, as it was kept; '' for nothing yet. */
  said: string;
  /** It was kept, or taken away again. */
  onSaid: (words: string) => void;
  /** Kept in the flow, so the browser's Back and Help now know where the person is. */
  place: ReleasePlace;
  onPlace: (place: ReleasePlace) => void;
  onMove: (place: ReleasePlace) => void;
  /** The companion may borrow the thought (PRD R31): never once the safety question came up. */
  mayPretend: boolean;
  onDone: () => void;
  onSkip: () => void;
  onSafetyQuestion: () => void;
}

/** Release: the leaf on the stream, and, if they like, what they would tell a friend first. */
export function ReleaseStep({
  said,
  onSaid,
  place,
  onPlace,
  onMove,
  onSafetyQuestion,
  ...props
}: Props) {
  const { thoughtId, thought, mayPretend } = props;
  const { error, fail } = useSaveError(
    'Couldn’t keep what you told me just now. It’s still in the box.',
  );

  /** The only way words are kept: past the safety phrase check first (H-30). */
  const keep = async (typed: string): Promise<boolean> => {
    const words = normaliseDumpText(typed);
    // Heavy ones always go on to the question: `said` may be this very box, kept while it was typed.
    if (words === said && !needsSafetyCheck(words)) return true;
    const goOn = await saveWords(words, () => saveKindWords(thoughtId, words), onSafetyQuestion);
    if (goOn) onSaid(words);
    return goOn;
  };

  // Back at the leaf with something in the box, by the button or the browser's Back: keep it, so
  // nothing typed is lost, and words that call for the safety question get it here too.
  const left = place.stage === 'leaf' ? place.draft : null;
  const latest = useRef({ keep, onPlace, fail });
  useEffect(() => {
    latest.current = { keep, onPlace, fail };
  });
  useEffect(() => {
    if (left === null) return;
    let gone = false;
    latest.current.keep(left).then(
      (goOn) => {
        if (goOn && !gone) latest.current.onPlace({ stage: 'leaf', draft: null });
      },
      () => {
        if (!gone) latest.current.fail();
      },
    );
    return () => {
      gone = true;
    };
  }, [left]);

  // The question is on its way: nothing else to look at or press until it is here.
  if (left !== null && needsSafetyCheck(left))
    return <section className="screen" aria-busy="true" />;

  // An open box with words in it stays open, whatever changed around it (words in another tab, say):
  // leaving it is what asks about them.
  if (place.stage !== 'leaf' && (mayPretend || place.draft !== null)) {
    return (
      <PretendMine
        thoughtId={thoughtId}
        thought={thought}
        said={said}
        place={place}
        onPlace={onPlace}
        onMove={onMove}
        onKeep={keep}
      />
    );
  }
  return (
    <Leaf
      {...props}
      keepError={place.draft === null ? null : error}
      hasWords={said.length > 0}
      onPretend={() => {
        // Words that couldn't be kept open the box again, never the bubble.
        onMove({ ...place, stage: said && place.draft === null ? 'heard' : 'pretend' });
      }}
    />
  );
}

type LeafProps = Pick<Props, 'thoughtId' | 'thought' | 'mayPretend' | 'onDone' | 'onSkip'> & {
  /** They have already said what they would tell a friend. */
  hasWords: boolean;
  onPretend: () => void;
  /** What was in the box couldn't be kept. */
  keepError: StepError | null;
};

/**
 * Release (Direction D): the thought rides a leaf on a night stream, and "Release it" lets the
 * stream carry it off: a picture of decentering ("leaves on a stream"). The companion watches it
 * go from the bank, then closes its eyes. Saving happens first; the drift is only the goodbye.
 * Nothing moves on by itself: the person continues when they're ready (WCAG 2.2.1, A11Y-8).
 */
function Leaf({
  thoughtId,
  thought,
  mayPretend,
  hasWords,
  onPretend,
  keepError,
  onDone,
  onSkip,
}: LeafProps) {
  const { error, fail } = useSaveError();
  const [stage, setStage] = useState<'here' | 'drifting' | 'gone'>('here');
  const released = stage !== 'here';
  const continueRef = useRef<HTMLButtonElement>(null);
  // "Release it" saves once; Continue moves on once.
  const busy = useRef(false);
  const finished = useRef(false);

  const release = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await saveResponse(thoughtId, { kind: 'release' });
      setStage('drifting');
    } catch {
      busy.current = false;
      fail();
    }
  };
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  };

  // The button that was pressed is replaced: keep focus on the next thing to do (A11Y-2).
  useEffect(() => {
    if (released) continueRef.current?.focus({ preventScroll: true });
  }, [released]);

  useEffect(() => {
    if (stage !== 'drifting') return;
    const id = setTimeout(
      () => {
        setStage('gone');
      },
      prefersReducedMotion() ? 0 : DRIFT_MS,
    );
    return () => {
      clearTimeout(id);
    };
  }, [stage]);

  return (
    <StepLayout
      title="Let it drift away"
      // They saw it and chose to let go: from then on it is about nothing they can still do.
      error={error ?? (released ? null : keepError)}
      outcome="release"
      className="release"
      actionsKey={released ? 'released' : 'here'}
      actions={
        released ? (
          <button ref={continueRef} type="button" className="btn primary" onClick={finish}>
            Continue
          </button>
        ) : (
          <>
            <button type="button" className="btn release-btn" onClick={() => void release()}>
              Release it
            </button>
            <SkipStep onSkip={onSkip} />
          </>
        )
      }
    >
      {/* It leads into the words on the leaf, so it goes when they do (its space stays). */}
      <p className={stage === 'gone' ? 'calm lead gone' : 'calm lead'}>
        I&rsquo;m noticing the thought that&hellip;
      </p>

      <div className="stream" data-stage={stage}>
        <svg
          className="stream-water"
          viewBox="0 0 520 420"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="stream-depth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="water-top" />
              <stop offset="0.45" className="water-mid" />
              <stop offset="1" className="water-deep" />
            </linearGradient>
          </defs>
          <path
            d="M0 22c40-14 80-14 120 0s80 14 120 0 80-14 120 0 80 14 120 0 40-14 40-14v412H0z"
            className="water-far"
          />
          <path
            d="M0 66c40-12 80-12 120 0s80 12 120 0 80-12 120 0 80 12 120 0 40-12 40-12v366H0z"
            fill="url(#stream-depth)"
          />
        </svg>
        <div className="stream-bank">
          <TouchCompanion mood={stage === 'gone' ? 'calm' : 'idle'} size={72} halo={false} />
          <svg className="stream-rock" viewBox="0 0 150 56" aria-hidden="true" focusable="false">
            <path
              d="M8 38C12 16 36 4 74 4s64 12 68 34c-20 7-46 9-68 9S26 45 8 38z"
              className="rock"
            />
            <path
              d="M30 19c12-7 26-9 42-9"
              className="rock-shine"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M2 40c20 9 46 11 72 11s54-2 72-11"
              className="ripple"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className={released ? 'leaf away' : 'leaf'}>
          <div className="leaf-bob">
            <svg className="leaf-shape" viewBox="0 0 280 150" aria-hidden="true" focusable="false">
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

      {/* The companion's offer (R31): read after the thought, drawn above the scene (flow.css). Its
          place is always here, so nothing moves when it goes. */}
      <div className="stream-offer">
        {mayPretend && !released && (
          <button type="button" className="btn stream-ask" onClick={onPretend}>
            {hasWords ? 'Read what you told me' : 'What would you tell a friend?'}
          </button>
        )}
      </div>

      <div className="stream-words" aria-live="polite">
        {stage === 'gone' ? (
          <>
            <p className="released-title">Off it goes.</p>
            <p>It may float back. That’s normal: you can let it pass again.</p>
          </>
        ) : (
          <p>Watch it drift downstream. You don&rsquo;t have to follow it.</p>
        )}
      </div>
    </StepLayout>
  );
}
