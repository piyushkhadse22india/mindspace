import { useFocusOnMount } from '../../lib/useFocusOnMount';

interface Props {
  onAgain: () => void;
}

/** The deliberate ending: no further suggestions, nothing left to do. */
export function ClosedScreen({ onAgain }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section className="screen closed" aria-labelledby="closed-title">
      <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
        Saved.
      </h1>
      <p className="calm">You don&rsquo;t need to hold this right now.</p>
      <button type="button" className="btn" onClick={onAgain}>
        Put something else down
      </button>
    </section>
  );
}
