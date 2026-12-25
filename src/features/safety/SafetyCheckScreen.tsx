import { SAFETY_WAIT_MS, useScreenStart } from '../../lib/useScreenStart';
import '../../styles/utility.css';

interface Props {
  onNeedsHelp: () => void;
  onSafe: () => void;
}

/**
 * SAFETY-CRITICAL (hazard H-10). Asks directly; never scores or concludes.
 * Asking about suicide does not increase suicidal thoughts (see the research report).
 */
export function SafetyCheckScreen({ onNeedsHelp, onSafe }: Props) {
  const headingRef = useScreenStart(undefined, SAFETY_WAIT_MS);
  return (
    <section className="screen safety" aria-labelledby="safety-title">
      <h1 id="safety-title" ref={headingRef} tabIndex={-1}>
        Can I check something?
      </h1>
      <p className="calm">Some of what you wrote sounds really heavy. Your words are saved.</p>
      <p className="question">Are you thinking about suicide or hurting yourself right now?</p>
      <div className="stack-buttons">
        <button type="button" className="btn primary" onClick={onNeedsHelp}>
          Yes
        </button>
        <button type="button" className="btn" onClick={onNeedsHelp}>
          I&rsquo;m not sure
        </button>
        <button type="button" className="btn" onClick={onSafe}>
          No, I&rsquo;m safe right now
        </button>
      </div>
    </section>
  );
}
