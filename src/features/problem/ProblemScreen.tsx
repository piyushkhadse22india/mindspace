import { routeFromHash } from '../../app/useRoute';
import { useScreenStart } from '../../lib/useScreenStart';
import { HelpLines, HelpNumbers, UrgentNote } from '../help/HelpLines';
import '../../styles/utility.css';

interface Props {
  onRetry: () => void;
  onStart: () => void;
}

/**
 * Shown in place of a screen that couldn't be drawn. It reads nothing and depends on nothing, so it
 * can't break in the same way; the header above it, with Help now, is still there.
 */
export function ProblemScreen({ onRetry, onStart }: Props) {
  const headingRef = useScreenStart();
  return (
    <section className="screen problem" aria-labelledby="problem-title">
      <h1 id="problem-title" ref={headingRef} tabIndex={-1}>
        This screen didn&rsquo;t open
      </h1>
      <p className="calm">
        Something went wrong in Mindspace, not in anything you did. What you saved is still on this
        device.
      </p>
      <div className="stack-buttons">
        <button type="button" className="btn primary" onClick={onRetry}>
          Try again
        </button>
        <button type="button" className="btn" onClick={onStart}>
          Go to the start
        </button>
      </div>
      <HelpNumbers />
    </section>
  );
}

/** The browser gives Mindspace nowhere to keep words, or doesn't answer when asked. */
export function StorageProblem({ onRetry }: { onRetry: () => void }) {
  const headingRef = useScreenStart();
  return (
    <section className="screen problem" aria-labelledby="problem-title">
      <h1 id="problem-title" ref={headingRef} tabIndex={-1}>
        Mindspace can&rsquo;t open its storage
      </h1>
      <p className="calm">
        Your words are kept on this device only, and this browser isn&rsquo;t giving Mindspace a
        place for them right now. That can happen in a private window, or when the device is almost
        full.
      </p>
      <div className="stack-buttons">
        <button type="button" className="btn primary" onClick={onRetry}>
          Try again
        </button>
      </div>
      <HelpNumbers />
    </section>
  );
}

/** Help now, when the rest of it can't be drawn: the numbers themselves, always. */
export function HelpOnly({ onBack }: { onBack: () => void }) {
  const headingRef = useScreenStart();
  return (
    <section className="screen help" aria-labelledby="help-title">
      <h1 id="help-title" ref={headingRef} tabIndex={-1}>
        You don&rsquo;t have to handle this alone
      </h1>
      <UrgentNote />
      <HelpLines />
      <button type="button" className="btn" onClick={onBack}>
        Back to Mindspace
      </button>
    </section>
  );
}

/** The app itself couldn't be drawn, its header with Help now included. */
export function WholePageProblem() {
  const toStart = () => {
    window.location.replace(window.location.pathname);
  };
  return (
    <div className="app">
      <main id="main">
        {routeFromHash(window.location.hash) === 'help' ? (
          <HelpOnly onBack={toStart} />
        ) : (
          <ProblemScreen
            onRetry={() => {
              window.location.reload();
            }}
            onStart={toStart}
          />
        )}
      </main>
    </div>
  );
}
