import type { OutcomeSummary } from '../../data/thoughts';
import { useFocusOnMount } from '../../lib/useFocusOnMount';

interface Props {
  summary: OutcomeSummary | null;
  onAgain: () => void;
  /** Night mode: the unload is saved for the morning; offer to sort it now anyway. */
  onSortNow?: () => void;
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
export function ClosedScreen({ summary, onAgain, onSortNow }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section className="screen closed" aria-labelledby="closed-title">
      <svg className="closed-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <circle cx="32" cy="32" r="30" fill="currentColor" opacity="0.14" />
        <path
          d="M20 33.5l8 8 16-17"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
        Saved.
      </h1>
      <p className="calm">
        {onSortNow ? 'It’ll be here in the morning.' : 'You don’t need to hold this right now.'}
      </p>
      {summary && <p className="hint">{describeSummary(summary)}</p>}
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
