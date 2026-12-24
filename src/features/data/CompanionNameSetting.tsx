import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { describedByError, FieldError } from '../../components/FieldError';
import { clearCompanionName, getCompanionName, setCompanionName } from '../../data/settings';
import { MAX_COMPANION_NAME_LENGTH, validateCompanionName } from '../../domain/companion';

const NAME_ERRORS = {
  empty: 'Type a name first, or leave it without one.',
  'too-long': `That’s a bit long. Up to ${String(MAX_COMPANION_NAME_LENGTH)} letters, please.`,
  characters: 'Letters, spaces and hyphens only, please.',
} as const;

type Status = { ok: boolean; text: string } | null;

/**
 * "Your companion" card in Your data (roadmap F5). An optional name, used only when the
 * companion says hello on Welcome and Unload; never on Help now, the safety check or the lock.
 */
export function CompanionNameSetting() {
  const id = useId();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const [stored, setStored] = useState<string | null | undefined>(undefined);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    getCompanionName()
      .then((name) => {
        if (cancelled) return;
        setStored(name);
        setValue(name ?? '');
      })
      .catch(() => {
        if (!cancelled) setStored(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus(null);
    const result = validateCompanionName(value);
    if (!result.ok) {
      setError(NAME_ERRORS[result.reason]);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const name = await setCompanionName(result.name);
      setStored(name);
      setValue(name);
      setStatus({ ok: true, text: `Saved. ${name} will say hello when you open Mindspace.` });
    } catch {
      setStatus({ ok: false, text: 'Couldn’t save the name. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setStatus(null);
    setError(null);
    setBusy(true);
    try {
      await clearCompanionName();
      setStored(null);
      setValue('');
      // Clear turns itself off now, so focus moves to the field instead of falling to the page.
      inputRef.current?.focus();
      setStatus({ ok: true, text: 'Name cleared. Your companion will greet you as before.' });
    } catch {
      setStatus({ ok: false, text: 'Couldn’t clear the name. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const loading = stored === undefined;
  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <section className="group companion-name" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Your companion</h2>
      <p id={hintId} className="hint">
        Give your companion a name if you like. It only uses it to say hello, up to{' '}
        {MAX_COMPANION_NAME_LENGTH} letters.
      </p>
      <form className="companion-name-form" onSubmit={(e) => void save(e)} noValidate>
        <label htmlFor={inputId} className="field-label">
          Companion’s name
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className="text-input"
          type="text"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          // Generous on purpose: the check below explains the limit instead of silently cutting.
          maxLength={MAX_COMPANION_NAME_LENGTH * 4}
          value={value}
          disabled={loading}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          {...describedByError(errorId, error)}
          aria-describedby={describedBy}
        />
        <FieldError id={errorId} message={error} />
        <div className="actions">
          <button
            type="button"
            className="btn"
            disabled={loading || busy || stored === null}
            onClick={() => void clear()}
          >
            Clear
          </button>
          <button type="submit" className="btn primary" disabled={loading || busy}>
            Save
          </button>
        </div>
      </form>
      {/* Mounted before it has anything to say, so the result is announced (WCAG 4.1.3). */}
      <p className={`${status?.ok === false ? 'error' : 'hint'} live-slot`} role="status">
        {status?.text ?? ''}
      </p>
    </section>
  );
}
