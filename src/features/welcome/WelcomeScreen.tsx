import { useLiveQuery } from 'dexie-react-hooks';
import { Companion } from '../../components/Companion';
import { SpeechBubble } from '../../components/SpeechBubble';
import { getCompanionName } from '../../data/settings';
import { welcomeGreeting } from '../../domain/companion';
import { useFocusOnMount } from '../../lib/useFocusOnMount';

interface Props {
  onStart: () => void;
}

/**
 * Shown once, on first open. Three short points and one button: it must never stand
 * between a person and Help now, which stays in the header above it.
 */
export function WelcomeScreen({ onStart }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const greeting = welcomeGreeting(useLiveQuery(getCompanionName, []) ?? null);
  return (
    <section className="screen welcome" aria-labelledby="welcome-title">
      <div className="companion-row rise">
        <Companion mood="happy" animated />
        <SpeechBubble>
          <h1 id="welcome-title" ref={headingRef} tabIndex={-1} className="bubble-title">
            {greeting && <span className="bubble-greeting">{greeting}</span>}
            {greeting && ' '}
            Welcome to Mindspace
          </h1>
        </SpeechBubble>
      </div>
      <ul className="welcome-points">
        <li>
          <span>
            <strong>Put down what&rsquo;s on your mind.</strong> Then sort it into small next steps,
            or let it rest.
          </span>
        </li>
        <li>
          <span>
            <strong>Private by default.</strong> Everything stays on this device. No account, no
            tracking.
          </span>
        </li>
        <li>
          <span>
            <strong>Help now is always at the top.</strong> If things feel too heavy, it connects
            you with people who can help.
          </span>
        </li>
      </ul>
      <div className="actions">
        <button type="button" className="btn primary" onClick={onStart}>
          Start
        </button>
      </div>
    </section>
  );
}
