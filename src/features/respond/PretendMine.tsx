import { useId, useRef } from 'react';
import { SpeechBubble } from '../../components/SpeechBubble';
import { TouchCompanion } from '../../components/TouchCompanion';
import type { ReleasePlace } from '../../domain/release';
import { intoView } from '../../lib/intoView';
import { saveKindWords } from '../../data/responses';
import { StepLayout, useSaveError } from './StepLayout';
import { isTooLong, TooLong } from './TooLong';
import { useKeepAsTyped } from './useKeepAsTyped';

interface Props {
  thoughtId: number;
  thought: string;
  /** What they said, as it was kept. */
  said: string;
  place: ReleasePlace;
  /** The words in the box changed: nothing moves. */
  onPlace: (place: ReleasePlace) => void;
  /** On to another part of the step. */
  onMove: (place: ReleasePlace) => void;
  /** Keeps what is in the box. Resolves to whether to go on; rejects when it couldn't be saved. */
  onKeep: (words: string) => Promise<boolean>;
}

/**
 * "What would you tell a friend?" (PRD R31): the companion borrows the thought, the person answers
 * it, and then sees their own words. It is pretend and says so: the companion needs nothing (H-25).
 * Its face stays plain throughout: it can’t know whether the thought is a small worry or a loss.
 */
export function PretendMine({ thoughtId, thought, said, place, onPlace, onMove, onKeep }: Props) {
  const wordsId = useId();
  const longId = useId();
  const { error, fail } = useSaveError('Couldn’t keep that just now. Please try again.');
  // A double tap saves once and moves on once (QA-2).
  const words = place.draft ?? said;
  useKeepAsTyped(thoughtId, words, saveKindWords, said);
  const busy = useRef(false);

  if (place.stage === 'heard' && said) {
    return (
      <StepLayout
        title="Does it fit you, too?"
        outcome="release"
        className="pretend"
        screenKey="heard"
        actions={
          <>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                onMove({ stage: 'leaf', draft: null });
              }}
            >
              Back to the leaf
            </button>
            <button
              type="button"
              className="btn link"
              onClick={() => {
                onMove({ stage: 'pretend', draft: null });
              }}
            >
              Change the words
            </button>
          </>
        }
      >
        <div className="pretend-scene">
          <TouchCompanion mood="idle" size={104} />
          <SpeechBubble>
            <p>You told me:</p>
            <blockquote className="pretend-words">{said}</blockquote>
          </SpeechBubble>
        </div>
        <p className="calm">
          Read it slowly, as if someone who likes you had said it. It doesn&rsquo;t have to fit, and
          you can still change it.
        </p>
      </StepLayout>
    );
  }

  const tooLong = isTooLong(words);
  const sayIt = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (await onKeep(words)) onMove({ stage: 'heard', draft: null });
    } catch {
      fail();
    } finally {
      busy.current = false;
    }
  };

  return (
    <StepLayout
      title="Pretend it’s mine"
      outcome="release"
      className="pretend"
      error={error}
      screenKey="pretend"
      actions={
        <>
          <button
            type="button"
            className="btn primary"
            disabled={words.trim().length === 0 || tooLong}
            onClick={() => void sayIt()}
          >
            Say it
          </button>
          {/* The leaf keeps what is in the box, however the person got there. */}
          <button
            type="button"
            className="btn link"
            onClick={() => {
              onMove({ ...place, stage: 'leaf' });
            }}
          >
            Back to the leaf
          </button>
        </>
      }
    >
      <div className="pretend-scene">
        <TouchCompanion mood="idle" size={104} />
        <SpeechBubble>
          <p>Let&rsquo;s pretend this is my thought, not yours:</p>
          <blockquote className="pretend-thought">{thought}</blockquote>
        </SpeechBubble>
      </div>
      <div className="step-ask">
        <label htmlFor={wordsId} className="step-question">
          What would you tell me?
        </label>
        <textarea
          id={wordsId}
          className="text-input pretend-input"
          rows={3}
          value={words}
          aria-invalid={tooLong}
          aria-describedby={longId}
          placeholder="e.g. That sounds hard. Go easy on yourself."
          autoComplete="off"
          onFocus={(e) => {
            // With large text it could open behind the docked buttons (WCAG 2.4.11).
            intoView(e.currentTarget);
          }}
          onChange={(e) => {
            onPlace({ ...place, draft: e.target.value });
          }}
        />
        <TooLong id={longId} words={words} />
      </div>
    </StepLayout>
  );
}
