import type { OutcomeSummary } from '../../data/thoughts';
import { useFocusOnMount } from '../../lib/useFocusOnMount';

interface Props {
  summary: OutcomeSummary | null;
  onAgain: () => void;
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
export function ClosedScreen({ summary, onAgain }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section className="screen closed" aria-labelledby="closed-title">
      <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
        Saved.
      </h1>
      <p className="calm">You don&rsquo;t need to hold this right now.</p>
      {summary && <p className="hint">{describeSummary(summary)}</p>}
      <button type="button" className="btn" onClick={onAgain}>
        Put something else down
      </button>
    </section>
  );
}
