import { useState } from 'react';
import type { OutcomeSummary } from '../../data/thoughts';
import { Companion } from '../../components/Companion';
import { useFocusOnMount } from '../../lib/useFocusOnMount';

interface Props {
  summary: OutcomeSummary | null;
  onAgain: () => void;
  /** Night mode: the unload is saved for the morning; offer to sort it now anyway. */
  onSortNow?: () => void;
  /** After a completed sort: the optional one-tap "Lighter than before?" (PRD R16). */
  onLighter?: (lighter: boolean) => Promise<void>;
}

const PHRASES: Record<keyof OutcomeSummary, string> = {
  act: 'to act on',
  plan: 'planned for later',
  soothe: 'to soothe',
  release: 'released',
};

export function describeSummary(summary: OutcomeSummary): string {
  const total = Object.values(summary).reduce((a, b) => a + b, 0);
  const parts = (Object.keys(PHRASES) as (keyof OutcomeSummary)[])
    .filter((k) => summary[k] > 0)
    .map((k) => `${summary[k]} ${PHRASES[k]}`);
  return `${total} ${total === 1 ? 'thought' : 'thoughts'}: ${parts.join(', ')}.`;
}

/** The deliberate ending: no further suggestions, nothing left to do. */
export function ClosedScreen({ summary, onAgain, onSortNow, onLighter }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section className="screen closed" aria-labelledby="closed-title">
      <Companion mood={onSortNow ? 'sleepy' : 'happy'} animated className="pop" />
      <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
        Saved.
      </h1>
      <p className="calm">
        {onSortNow ? 'It’ll be here in the morning.' : 'You don’t need to hold this right now.'}
      </p>
      {summary && <p className="hint">{describeSummary(summary)}</p>}
      {onLighter && <LighterCheck onAnswer={onLighter} />}
      <div className="actions">
        <button type="button" className="btn" onClick={onAgain}>
          Put something else down
        </button>
        {onSortNow && (
          <button type="button" className="btn" onClick={onSortNow}>
            Sort it now instead
          </button>
        )}
      </div>
    </section>
  );
}

/** Optional, asked once, never repeated: a quiet signal of whether the session helped. */
function LighterCheck({ onAnswer }: { onAnswer: (lighter: boolean) => Promise<void> }) {
  const [state, setState] = useState<'asking' | 'saved' | 'error'>('asking');
  const answer = (lighter: boolean) => {
    onAnswer(lighter).then(
      () => {
        setState('saved');
      },
      () => {
        setState('error');
      },
    );
  };

  if (state === 'saved') {
    return (
      <p className="hint" role="status">
        Thanks. That stays on this device.
      </p>
    );
  }
  return (
    <div className="lighter" role="group" aria-labelledby="lighter-q">
      <p id="lighter-q" className="lighter-q">
        Lighter than before?
      </p>
      <div className="lighter-options">
        <button
          type="button"
          className="btn small"
          onClick={() => {
            answer(true);
          }}
        >
          Yes
        </button>
        <button
          type="button"
          className="btn small"
          onClick={() => {
            answer(false);
          }}
        >
          Not really
        </button>
      </div>
      {state === 'error' && (
        <p className="error" role="alert">
          Couldn’t save that. It’s fine to skip it.
        </p>
      )}
    </div>
  );
}
