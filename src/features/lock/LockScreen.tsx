import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type SyntheticEvent,
} from 'react';
import {
  DamagedLockError,
  getLockProblem,
  getPasscodePause,
  passcodeRetryDelayMs,
  PasscodePausedError,
  subscribeLock,
  unlock,
} from '../../data/appLock';
import { discardLaunchCapture } from '../../app/launchCapture';
import { eraseAfterForgottenPasscode } from '../../data/history';
import { WrongPasscodeError } from '../../lib/appLockCrypto';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { Companion } from '../../components/Companion';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import '../../styles/utility.css';

/**
 * No lockout (someone in distress must never be shut out), only a growing pause after 3 misses.
 * The pause is kept by the data layer, so it survives a reload (SEC-8, QA-5).
 */
export const retryDelayMs = passcodeRetryDelayMs;

export function seconds(ms: number): string {
  const n = Math.max(1, Math.ceil(ms / 1000));
  return `${String(n)} ${n === 1 ? 'second' : 'seconds'}`;
}

/** The plain words for a running pause. */
export function waitMessage(ms: number): string {
  return `Please wait ${seconds(ms)} before trying again.`;
}

interface Props {
  onHelp: () => void;
}

/** Shown instead of everything private while the app lock is on (ADR 0009). Help now stays open. */
export function LockScreen({ onHelp }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const inputId = useId();
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  // Milliseconds left in the pause after wrong passcodes; 0 when a passcode may be tried.
  const [waitMs, setWaitMs] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  // SEC-14: a damaged lock record can't be opened by any passcode; erasing is the way forward.
  const damaged = useSyncExternalStore(subscribeLock, getLockProblem) === 'damaged';
  const [forgot, setForgot] = useState<'closed' | 'explain' | 'confirm'>('closed');
  // Focus targets as the forgot panel opens and closes, so focus never falls to <body> (A11Y-2).
  const inputRef = useRef<HTMLInputElement>(null);
  const forgotRef = useRef<HTMLButtonElement>(null);
  const forgotTitleRef = useRef<HTMLHeadingElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const focusAfterRender = useFocusAfterRender();
  const waiting = waitMs > 0;

  const closeForgot = () => {
    setForgot('closed');
    focusAfterRender(forgotRef);
  };

  // A pause still running from before a reload applies here too (QA-5).
  useEffect(() => {
    let cancelled = false;
    getPasscodePause()
      .then((ms) => {
        if (cancelled || ms <= 0) return;
        setWaitMs(ms);
        setMessage(waitMessage(ms));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // When the pause ends, the button opens again and the wait message goes (QA-5).
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => {
      setWaitMs(0);
      setMessage(null);
    }, waitMs);
    return () => {
      clearTimeout(id);
    };
  }, [waiting, waitMs]);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passcode || busy || waiting) return;
    setBusy(true);
    setMessage(null);
    try {
      await unlock(passcode);
    } catch (e) {
      setPasscode('');
      if (e instanceof PasscodePausedError) {
        setWaitMs(e.waitMs);
        setMessage(waitMessage(e.waitMs));
      } else if (e instanceof WrongPasscodeError) {
        const pause = await getPasscodePause().catch(() => 0);
        setWaitMs(pause);
        setMessage(
          pause
            ? `That passcode isn’t right. You can try again in ${seconds(pause)}.`
            : 'That passcode isn’t right.',
        );
      } else if (!(e instanceof DamagedLockError)) {
        // A damaged lock has its own notice below; anything else is worth another try.
        setMessage('Couldn’t unlock just now. Please try again.');
      }
      setBusy(false);
      // Unlock was disabled while busy, which drops focus: back to the passcode field.
      focusAfterRender(inputRef);
    }
  };

  return (
    <section className="screen lock" aria-labelledby="lock-title">
      <div className="lock-head">
        {/* The only companion mood allowed here: sleepy and still (docs/design/direction-d.md). */}
        <Companion mood="sleepy" size={84} />
        <h1 id="lock-title" ref={headingRef} tabIndex={-1}>
          Mindspace is locked
        </h1>
        <p className="hint">Enter your passcode to see your thoughts.</p>
      </div>
      <form className="lock-form" onSubmit={(e) => void submit(e)}>
        <label htmlFor={inputId} className="field-label">
          Passcode
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className="text-input"
          type="password"
          autoComplete="current-password"
          value={passcode}
          onChange={(e) => {
            setPasscode(e.target.value);
          }}
        />
        {message && (
          <p className="error" role="alert">
            {message}
          </p>
        )}
        {damaged && (
          <div className="confirm-panel" role="alert">
            <p>
              Mindspace can&rsquo;t open its lock on this device: the lock is damaged, so no
              passcode can open it. You can erase and start over. Your safety plan stays.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setForgot('confirm');
                focusAfterRender(cancelRef);
              }}
            >
              Erase and start over
            </button>
          </div>
        )}
        <div className="actions">
          <button type="submit" className="btn primary" disabled={!passcode || busy || waiting}>
            {busy ? 'Unlocking…' : 'Unlock'}
          </button>
        </div>
      </form>

      <button type="button" className="btn lock-help" onClick={onHelp}>
        Need help now? You don&rsquo;t need to unlock
      </button>

      {forgot === 'closed' && (
        <button
          ref={forgotRef}
          type="button"
          className="btn link"
          onClick={() => {
            setForgot('explain');
            focusAfterRender(forgotTitleRef);
          }}
        >
          Forgot your passcode?
        </button>
      )}
      {forgot !== 'closed' && (
        <section className="notice" aria-labelledby="forgot-title">
          <h2 id="forgot-title" ref={forgotTitleRef} tabIndex={-1}>
            If you&rsquo;ve forgotten it
          </h2>
          <p>
            Your passcode is the only key to what&rsquo;s saved here. Nobody can recover it,
            including us. You can erase everything on this device except your safety plan, and start
            over. A backup file can be restored afterwards with its own passphrase.
          </p>
          {forgot === 'explain' ? (
            <div className="actions">
              <button type="button" className="btn" onClick={closeForgot}>
                Keep trying
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setForgot('confirm');
                  // The safe choice gets focus first.
                  focusAfterRender(cancelRef);
                }}
              >
                Erase everything and start over
              </button>
            </div>
          ) : (
            <div
              className="confirm confirm-panel"
              role="group"
              aria-label="Confirm erase everything"
            >
              {/* QA-6: the safety plan is kept (it sits outside the lock and protects in a crisis). */}
              <p>
                This deletes every entry, with its thoughts, steps and plans, and every setting on
                this device. Your safety plan stays, so Help now still shows it. It can&rsquo;t be
                undone.
              </p>
              <div className="actions">
                <button ref={cancelRef} type="button" className="btn" onClick={closeForgot}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    discardLaunchCapture();
                    eraseAfterForgottenPasscode().catch(() => {
                      setMessage('Couldn’t erase. Please try again.');
                    });
                  }}
                >
                  Yes, erase everything
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
