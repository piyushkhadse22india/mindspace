import { useEffect, useId, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { removeSafetyPlan, saveSafetyPlan } from '../../data/safetyPlan';
import {
  MAX_CONTACT_NAME,
  MAX_HELP_ITEM,
  MAX_HELP_ITEMS,
  validateSafetyPlan,
  type SafetyPlan,
  type SafetyPlanErrors,
} from '../../domain/safetyPlan';
import { phoneForReading } from '../../domain/phone';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { telHref } from './crisisResources';

/**
 * SAFETY-CRITICAL (hazards H-20, H-21). The card sits between the urgent instruction and the
 * helplines; the editor is rendered below the helplines so it can never push them down.
 */
export function SafetyPlanCard({
  plan,
  onEdit,
  focus,
  editControl,
}: {
  plan: SafetyPlan;
  onEdit: () => void;
  focus: boolean;
  /** Replaces "Edit plan", e.g. while Mindspace is locked (SEC-2). Null shows nothing. */
  editControl?: ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) headingRef.current?.focus();
  }, [focus]);

  return (
    <section className="plan" aria-labelledby="plan-title">
      <h2 id="plan-title" ref={headingRef} tabIndex={-1}>
        Your plan
      </h2>
      {plan.contactName && plan.contactPhone && (
        <div className="plan-contact">
          <a className="btn call" href={telHref(plan.contactPhone)}>
            Call {plan.contactName}
          </a>
          <p className="fine">{phoneForReading(plan.contactPhone)}</p>
        </div>
      )}
      {plan.helps.length > 0 && (
        <>
          <h3 className="plan-subtitle">Things that help me</h3>
          <ul className="plan-helps">
            {plan.helps.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </>
      )}
      {editControl === undefined ? (
        <button type="button" className="btn small" onClick={onEdit}>
          Edit plan
        </button>
      ) : (
        editControl
      )}
    </section>
  );
}

export function SafetyPlanEditor({
  plan,
  onDone,
}: {
  plan: SafetyPlan | null;
  onDone: () => void;
}) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const nameId = useId();
  const phoneId = useId();
  const helpsId = useId();
  const [name, setName] = useState(plan?.contactName ?? '');
  const [phone, setPhone] = useState(plan?.contactPhone ?? '');
  const [helps, setHelps] = useState<string[]>(() =>
    Array.from({ length: MAX_HELP_ITEMS }, (_, i) => plan?.helps[i] ?? ''),
  );
  const [errors, setErrors] = useState<SafetyPlanErrors>({});
  const [failed, setFailed] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const focusAfterRender = useFocusAfterRender();
  const [focusInvalid, setFocusInvalid] = useState(0);

  // A11Y-6: after a failed save, focus the first field marked invalid so its error is read out;
  // a plan-wide error (role="alert") is announced as it appears and focus goes to the name.
  useEffect(() => {
    if (focusInvalid === 0) return;
    const form = formRef.current;
    const first = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (first ?? form?.querySelector<HTMLElement>('input'))?.focus();
  }, [focusInvalid]);

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateSafetyPlan({ contactName: name, contactPhone: phone, helps });
    if (!result.ok) {
      setErrors(result.errors);
      setFocusInvalid((n) => n + 1);
      return;
    }
    setErrors({});
    try {
      await saveSafetyPlan(result.plan);
      onDone();
    } catch {
      setFailed(true);
    }
  };

  const remove = async () => {
    try {
      await removeSafetyPlan();
      onDone();
    } catch {
      setFailed(true);
    }
  };

  const describedBy = (id: string, error: string | undefined) =>
    error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {};

  return (
    <form
      ref={formRef}
      className="plan-editor"
      onSubmit={(e) => void save(e)}
      aria-labelledby="plan-editor-title"
    >
      <h2 id="plan-editor-title" ref={headingRef} tabIndex={-1}>
        {plan ? 'Edit your plan' : 'Make your plan'}
      </h2>
      <p className="hint">
        For hard moments: someone you can call, and things that help you get through. It stays on
        this device and shows here even when Mindspace is locked.
      </p>
      {errors.plan && (
        <p className="error" role="alert">
          {errors.plan}
        </p>
      )}

      <fieldset className="plan-fieldset">
        <legend>Someone I can call</legend>
        <label htmlFor={nameId} className="field-label">
          Name
        </label>
        <input
          id={nameId}
          className="text-input"
          type="text"
          autoComplete="off"
          maxLength={MAX_CONTACT_NAME}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
          {...describedBy(nameId, errors.contactName)}
        />
        {errors.contactName && (
          <p id={`${nameId}-error`} className="error">
            {errors.contactName}
          </p>
        )}
        <label htmlFor={phoneId} className="field-label">
          Phone number
        </label>
        <input
          id={phoneId}
          className="text-input"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
          }}
          {...describedBy(phoneId, errors.contactPhone)}
        />
        {errors.contactPhone && (
          <p id={`${phoneId}-error`} className="error">
            {errors.contactPhone}
          </p>
        )}
      </fieldset>

      <fieldset className="plan-fieldset">
        <legend>Things that help me</legend>
        {helps.map((value, i) => (
          <div key={i} className="plan-field">
            <label htmlFor={`${helpsId}-${String(i)}`} className="field-label">
              Thing that helps {i + 1}
            </label>
            <input
              id={`${helpsId}-${String(i)}`}
              className="text-input"
              type="text"
              autoComplete="off"
              maxLength={MAX_HELP_ITEM}
              placeholder={i === 0 ? 'e.g. Step outside and walk to the corner' : ''}
              value={value}
              onChange={(e) => {
                setHelps(helps.map((h, j) => (j === i ? e.target.value : h)));
              }}
              {...describedBy(helpsId, errors.helps)}
            />
          </div>
        ))}
        {errors.helps && (
          <p id={`${helpsId}-error`} className="error">
            {errors.helps}
          </p>
        )}
      </fieldset>

      {failed && (
        <p className="error" role="alert">
          Couldn&rsquo;t save your plan. Please try again.
        </p>
      )}

      {confirmingRemove ? (
        <div className="confirm confirm-panel" role="group" aria-label="Confirm remove plan">
          <p>Remove your plan from this device?</p>
          <div className="actions">
            <button
              ref={keepRef}
              type="button"
              className="btn"
              onClick={() => {
                setConfirmingRemove(false);
                focusAfterRender(removeRef);
              }}
            >
              Keep it
            </button>
            <button type="button" className="btn danger" onClick={() => void remove()}>
              Remove plan
            </button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="btn" onClick={onDone}>
            Cancel
          </button>
          {plan && (
            <button
              ref={removeRef}
              type="button"
              className="btn"
              onClick={() => {
                setConfirmingRemove(true);
                // The safe choice gets focus first.
                focusAfterRender(keepRef);
              }}
            >
              Remove plan
            </button>
          )}
          <button type="submit" className="btn primary">
            Save plan
          </button>
        </div>
      )}
    </form>
  );
}
