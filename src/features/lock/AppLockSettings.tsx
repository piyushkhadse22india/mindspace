import { useId, useRef, useState, type Ref } from 'react';
import { describedByError, FieldError } from '../../components/FieldError';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import {
  changePasscode,
  disableAppLock,
  enableAppLock,
  lockNow,
  PasscodePausedError,
} from '../../data/appLock';
import { MIN_PASSCODE_LENGTH, WrongPasscodeError } from '../../lib/appLockCrypto';
import { waitMessage } from './LockScreen';
import { useLockStatus } from './useLockStatus';

type Mode = 'idle' | 'change' | 'off';
type Status = { ok: boolean; text: string } | null;

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  inputRef,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'new-password' | 'current-password';
  inputRef?: Ref<HTMLInputElement>;
  /** An error about this field: linked to it and announced (A11Y-7). */
  error?: { id: string; message: string | null };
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
        ref={inputRef}
        {...(error ? describedByError(error.id, error.message) : {})}
      />
      {error && <FieldError id={error.id} message={error.message} />}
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
  const mismatchId = useId();
  // Focus targets, so focus never falls to <body> when a form opens or closes (A11Y-2).
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  const offRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const focusAfterRender = useFocusAfterRender();

  const reset = () => {
    setCurrent('');
    setNext('');
    setAgain('');
    setMode('idle');
  };

  const open = (next: Mode) => {
    setStatus(null);
    setMode(next);
    focusAfterRender(firstFieldRef);
  };

  const cancel = () => {
    focusAfterRender(mode === 'off' ? offRef : changeRef);
    reset();
  };

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    setStatus(null);
    try {
      await action();
      reset();
      setStatus({ ok: true, text: done });
      // The form that had focus is gone: the result is the next sensible place.
      focusAfterRender(statusRef);
    } catch (e) {
      // The button was disabled while busy, which drops focus: go back to the passcode field.
      focusAfterRender(mode === 'idle' ? statusRef : firstFieldRef);
      setStatus({
        ok: false,
        text:
          e instanceof WrongPasscodeError
            ? 'That passcode isn’t right.'
            : e instanceof PasscodePausedError
              ? waitMessage(e.waitMs)
              : 'Something went wrong. Nothing was changed; please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const newOk = next.length >= MIN_PASSCODE_LENGTH && next === again;
  const mismatch = again.length > 0 && next !== again ? 'The passcodes don’t match.' : null;
  const mismatchError = { id: mismatchId, message: mismatch };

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
            error={mismatchError}
          />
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
                ref={changeRef}
                type="button"
                className="btn"
                onClick={() => {
                  open('change');
                }}
              >
                Change passcode
              </button>
              <button
                ref={offRef}
                type="button"
                className="btn"
                onClick={() => {
                  open('off');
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
                inputRef={firstFieldRef}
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
                error={mismatchError}
              />
              <div className="actions">
                <button type="button" className="btn" onClick={cancel}>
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
                inputRef={firstFieldRef}
              />
              <div className="actions">
                <button type="button" className="btn" onClick={cancel}>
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
      <p
        ref={statusRef}
        className={`${status?.ok === false ? 'error' : 'hint'} live-slot`}
        role="status"
        tabIndex={-1}
      >
        {status?.text ?? ''}
      </p>
    </section>
  );
}
