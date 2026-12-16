import { useId, useState } from 'react';
import { changePasscode, disableAppLock, enableAppLock, lockNow } from '../../data/appLock';
import { MIN_PASSCODE_LENGTH, WrongPasscodeError } from '../../lib/appLockCrypto';
import { useLockStatus } from './useLockStatus';

type Mode = 'idle' | 'change' | 'off';
type Status = { ok: boolean; text: string } | null;

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'new-password' | 'current-password';
}) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        className="text-input"
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
    </>
  );
}

/** "App lock" section of Your data (R15, ADR 0009). */
export function AppLockSettings() {
  const lock = useLockStatus();
  const [mode, setMode] = useState<Mode>('idle');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const reset = () => {
    setCurrent('');
    setNext('');
    setAgain('');
    setMode('idle');
  };

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    setStatus(null);
    try {
      await action();
      reset();
      setStatus({ ok: true, text: done });
    } catch (e) {
      setStatus({
        ok: false,
        text:
          e instanceof WrongPasscodeError
            ? 'That passcode isn’t right.'
            : 'Something went wrong. Nothing was changed; please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const newOk = next.length >= MIN_PASSCODE_LENGTH && next === again;
  const mismatch = again.length > 0 && next !== again;

  return (
    <section className="group" aria-labelledby="app-lock-title">
      <h2 id="app-lock-title">App lock</h2>
      {lock !== 'unlocked' ? (
        <>
          <p className="hint">
            Ask for a passcode each time Mindspace opens, and keep your thoughts encrypted on this
            device.
          </p>
          <p className="hint">
            Use at least {MIN_PASSCODE_LENGTH} characters. A 6-digit number could be guessed within
            minutes by someone who copies this browser&rsquo;s data to a powerful computer; four or
            more random words would take far longer than a lifetime. If you forget your passcode,
            nothing can be recovered.
          </p>
          <PasswordField
            label="New passcode"
            value={next}
            onChange={setNext}
            autoComplete="new-password"
          />
          <PasswordField
            label="Type the new passcode again"
            value={again}
            onChange={setAgain}
            autoComplete="new-password"
          />
          {mismatch && <p className="error">The passcodes don&rsquo;t match.</p>}
          <div className="actions">
            <button
              type="button"
              className="btn primary"
              disabled={!newOk || busy}
              onClick={() =>
                void run(
                  () => enableAppLock(next),
                  'App lock is on. You’ll need your passcode each time you open Mindspace.',
                )
              }
            >
              {busy ? 'Encrypting…' : 'Turn on app lock'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hint">
            App lock is on. Your thoughts are encrypted on this device, and Mindspace locks itself
            after 5 minutes away. Help now always works without unlocking.
          </p>
          {mode === 'idle' && (
            <div className="actions">
              <button type="button" className="btn" onClick={lockNow}>
                Lock now
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setStatus(null);
                  setMode('change');
                }}
              >
                Change passcode
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setStatus(null);
                  setMode('off');
                }}
              >
                Turn off app lock
              </button>
            </div>
          )}
          {mode === 'change' && (
            <>
              <PasswordField
                label="Current passcode"
                value={current}
                onChange={setCurrent}
                autoComplete="current-password"
              />
              <PasswordField
                label="New passcode"
                value={next}
                onChange={setNext}
                autoComplete="new-password"
              />
              <PasswordField
                label="Type the new passcode again"
                value={again}
                onChange={setAgain}
                autoComplete="new-password"
              />
              {mismatch && <p className="error">The passcodes don&rsquo;t match.</p>}
              <div className="actions">
                <button type="button" className="btn" onClick={reset}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={!current || !newOk || busy}
                  onClick={() => void run(() => changePasscode(current, next), 'Passcode changed.')}
                >
                  {busy ? 'Saving…' : 'Save new passcode'}
                </button>
              </div>
            </>
          )}
          {mode === 'off' && (
            <>
              <PasswordField
                label="Current passcode"
                value={current}
                onChange={setCurrent}
                autoComplete="current-password"
              />
              <div className="actions">
                <button type="button" className="btn" onClick={reset}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={!current || busy}
                  onClick={() =>
                    void run(
                      () => disableAppLock(current),
                      'App lock is off. Your thoughts are no longer encrypted on this device.',
                    )
                  }
                >
                  {busy ? 'Decrypting…' : 'Turn off'}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {status && (
        <p className={status.ok ? 'hint' : 'error'} role="status">
          {status.text}
        </p>
      )}
    </section>
  );
}
