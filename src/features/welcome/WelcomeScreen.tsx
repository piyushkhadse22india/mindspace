import { useLiveQuery } from 'dexie-react-hooks';
import { ActionDock } from '../../components/ActionDock';
import { TouchCompanion } from '../../components/TouchCompanion';
import { useCompanionTouch } from '../../components/useCompanionTouch';
import { getCompanionName } from '../../data/settings';
import { welcomeGreeting } from '../../domain/companion';
import { useScreenStart } from '../../lib/useScreenStart';

interface Props {
  onStart: () => void;
}

/**
 * Shown once, on first open. A face, what this is for, two short promises and one button: it must
 * never stand between a person and Help now, which stays in the header above it.
 */
export function WelcomeScreen({ onStart }: Props) {
  const headingRef = useScreenStart();
  const touchable = useCompanionTouch();
  const greeting = welcomeGreeting(
    useLiveQuery(() => getCompanionName().catch(() => null), []) ?? null,
  );
  return (
    <section className="screen welcome" aria-labelledby="welcome-title">
      <div className="welcome-body rise">
        <div className="welcome-companion">
          <TouchCompanion mood="happy" size={160} />
          {touchable && <p className="fine">Go on, give me a poke.</p>}
        </div>
        <h1 id="welcome-title" ref={headingRef} tabIndex={-1}>
          {greeting && <span className="bubble-greeting">{greeting}</span>}
          {greeting && ' '}
          Put down what&rsquo;s on your mind.
        </h1>
        <ul className="welcome-points">
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <rect x="6" y="2.5" width="12" height="19" rx="3" />
              <path d="M9.3 12.2l2 2 3.6-4" />
            </svg>
            Stays on this device. No account.
          </li>
          <li>
            <svg className="help" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="9.5" />
              <circle cx="12" cy="12" r="4" />
              <path d="M5.3 5.3l3.9 3.9M14.8 14.8l3.9 3.9M18.7 5.3l-3.9 3.9M9.2 14.8l-3.9 3.9" />
            </svg>
            Help now is always at the top.
          </li>
        </ul>
      </div>
      <ActionDock>
        <button type="button" className="btn primary" onClick={onStart}>
          Start
        </button>
      </ActionDock>
    </section>
  );
}
