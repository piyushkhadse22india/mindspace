import { useEffect, useId, useState, type SyntheticEvent } from 'react';
import { unlock } from '../../data/appLock';
import { deleteEverything } from '../../data/history';
import { WrongPasscodeError } from '../../lib/appLockCrypto';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { Companion } from '../../components/Companion';
import '../../styles/utility.css';

/** No lockout (someone in distress must never be shut out), only a growing pause after 3 misses. */
export function retryDelayMs(failures: number): number {
  return failures < 3 ? 0 : Math.min(2 ** (failures - 3) * 1000, 30_000);
}

const seconds = (ms: number) => {
  const n = Math.round(ms / 1000);
  return `${String(n)} ${n === 1 ? 'second' : 'seconds'}`;
};

interface Props {
  onHelp: () => void;
}

/** Shown instead of everything private while the app lock is on (ADR 0009). Help now stays open. */
export function LockScreen({ onHelp }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const inputId = useId();
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [forgot, setForgot] = useState<'closed' | 'explain' | 'confirm'>('closed');

  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => {
      setWaiting(false);
    }, retryDelayMs(failures));
    return () => {
      clearTimeout(id);
    };
  }, [waiting, failures]);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passcode || busy || waiting) return;
    setBusy(true);
    setMessage(null);
    try {
      await unlock(passcode);
    } catch (e) {
      const next = failures + 1;
      setFailures(next);
      setPasscode('');
      const delay = retryDelayMs(next);
      setMessage(
        e instanceof WrongPasscodeError
          ? delay
            ? `That passcode isn’t right. You can try again in ${seconds(delay)}.`
            : 'That passcode isn’t right.'
          : 'Couldn’t unlock just now. Please try again.',
      );
      if (delay) setWaiting(true);
      setBusy(false);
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
          type="button"
          className="btn link"
          onClick={() => {
            setForgot('explain');
          }}
        >
          Forgot your passcode?
        </button>
      )}
      {forgot !== 'closed' && (
        <section className="notice" aria-labelledby="forgot-title">
          <h2 id="forgot-title">If you&rsquo;ve forgotten it</h2>
          <p>
            Your passcode is the only key to what&rsquo;s saved here. Nobody can recover it,
            including us. You can erase everything on this device and start over. A backup file can
            be restored afterwards with its own passphrase.
          </p>
          {forgot === 'explain' ? (
            <div className="actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setForgot('closed');
                }}
              >
                Keep trying
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setForgot('confirm');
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
              <p>
                This deletes every unload, thought, plan and setting on this device. It can&rsquo;t
                be undone.
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setForgot('closed');
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    deleteEverything().catch(() => {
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
