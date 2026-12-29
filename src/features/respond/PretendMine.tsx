import { useId, useRef } from 'react';
import { SpeechBubble } from '../../components/SpeechBubble';
import { TouchCompanion } from '../../components/TouchCompanion';
import { saveKindWords } from '../../data/responses';
import { MAX_STEP_LENGTH } from '../../domain/feelings';
import type { ReleasePlace } from '../../domain/release';
import { saveWords } from './saveWords';
import { StepLayout, useSaveError } from './StepLayout';

interface Props {
  thoughtId: number;
  thought: string;
  place: ReleasePlace;
  /** The words changed: nothing moves. */
  onPlace: (place: ReleasePlace) => void;
  /** On to another part of the step. */
  onMove: (place: ReleasePlace) => void;
  onSafetyQuestion: () => void;
}

/**
 * "What would I tell a friend?" (PRD R31): the companion borrows the thought, the person answers
 * it, and then sees their own words. It is pretend and says so: the companion needs nothing (H-25).
 */
export function PretendMine({
  thoughtId,
  thought,
  place,
  onPlace,
  onMove,
  onSafetyQuestion,
}: Props) {
  const wordsId = useId();
  const { error, fail } = useSaveError('Couldn’t keep that just now. Please try again.');
  // A double tap saves once and moves on once (QA-2).
  const busy = useRef(false);

  const hear = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const goOn = await saveWords(
        place.words,
        () => saveKindWords(thoughtId, place.words),
        onSafetyQuestion,
      );
      if (goOn) onMove({ ...place, stage: 'heard' });
    } catch {
      fail();
    } finally {
      busy.current = false;
    }
  };

  if (place.stage === 'heard') {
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
                onMove({ ...place, stage: 'leaf' });
              }}
            >
              Back to the leaf
            </button>
            <button
              type="button"
              className="btn link"
              onClick={() => {
                onMove({ ...place, stage: 'pretend' });
              }}
            >
              Change the words
            </button>
          </>
        }
      >
        <div className="pretend-scene">
          <TouchCompanion mood="happy" size={104} />
          <SpeechBubble>
            <p>You told me:</p>
            <blockquote className="pretend-words">{place.words}</blockquote>
          </SpeechBubble>
        </div>
        <p className="calm">
          Read it once more, slowly, as if someone who likes you had said it. If it sounds harsh,
          change it to something kinder.
        </p>
      </StepLayout>
    );
  }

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
            disabled={place.words.trim().length === 0}
            onClick={() => void hear()}
          >
            Say it
          </button>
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
        <TouchCompanion mood="curious" size={104} />
        <SpeechBubble>
          <p>I’m a pebble, so I can only pretend. But say this was on my mind:</p>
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
          value={place.words}
          maxLength={MAX_STEP_LENGTH}
          placeholder="e.g. One awkward moment doesn’t undo a friendship."
          autoComplete="off"
          onChange={(e) => {
            onPlace({ ...place, words: e.target.value });
          }}
        />
      </div>
    </StepLayout>
  );
}
