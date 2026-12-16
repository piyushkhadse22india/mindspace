/**
 * SAFETY-CRITICAL. A deliberately small personal safety plan (spec M5, R13): someone to call,
 * and things that help, in Mindspace's own wording. Informed by the principles of the Safety
 * Planning Intervention (Stanley & Brown, 2012); it does not implement or reproduce that
 * copyrighted form.
 * See docs/safety/clinical-safety.md (H-20, H-21) before changing it.
 */
import { normaliseDumpText } from './dump';
import { DIAL_PATTERN } from './phone';
export const MAX_CONTACT_NAME = 60;
export const MAX_HELP_ITEM = 120;
export const MAX_HELP_ITEMS = 3;

export interface SafetyPlan {
  contactName: string;
  /** Normalised: digits with an optional leading +. Empty when no contact is set. */
  contactPhone: string;
  helps: string[];
}

export interface SafetyPlanInput {
  contactName: string;
  contactPhone: string;
  helps: readonly string[];
}

export interface SafetyPlanErrors {
  contactName?: string;
  contactPhone?: string;
  helps?: string;
  plan?: string;
}

export type SafetyPlanValidation =
  { ok: true; plan: SafetyPlan } | { ok: false; errors: SafetyPlanErrors };

/** Strips spaces, dashes, dots and brackets; returns null unless what remains can be dialled. */
export function normalisePhone(raw: string): string | null {
  const compact = raw.trim().replace(/[\s\-.()]/g, '');
  return DIAL_PATTERN.test(compact) ? compact : null;
}

const oneLine = (s: string) => normaliseDumpText(s).replace(/\s+/g, ' ');

export function validateSafetyPlan(input: SafetyPlanInput): SafetyPlanValidation {
  const errors: SafetyPlanErrors = {};
  const contactName = oneLine(input.contactName);
  const rawPhone = input.contactPhone.trim();
  const contactPhone = rawPhone ? normalisePhone(rawPhone) : '';
  const helps = input.helps.map(oneLine).filter(Boolean);

  if (contactName.length > MAX_CONTACT_NAME) {
    errors.contactName = `Use ${String(MAX_CONTACT_NAME)} characters or fewer.`;
  }
  if (contactPhone === null) {
    errors.contactPhone = 'Enter a phone number using digits, like 98765 43210 or +91 98765 43210.';
  }
  if (contactName && rawPhone === '') errors.contactPhone = 'Add their phone number.';
  if (!contactName && rawPhone !== '') errors.contactName = 'Add their name.';
  if (helps.length > MAX_HELP_ITEMS) errors.helps = `Keep it to ${String(MAX_HELP_ITEMS)} things.`;
  if (helps.some((h) => h.length > MAX_HELP_ITEM)) {
    errors.helps = `Keep each one to ${String(MAX_HELP_ITEM)} characters or fewer.`;
  }
  if (!contactName && rawPhone === '' && helps.length === 0) {
    errors.plan = 'Add someone to call or something that helps.';
  }

  if (Object.keys(errors).length > 0 || contactPhone === null) return { ok: false, errors };
  return { ok: true, plan: { contactName, contactPhone, helps } };
}

/** Checks data read back from storage, so a damaged record is never rendered as a plan. */
export function isSafetyPlan(value: unknown): value is SafetyPlan {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.contactName !== 'string' || typeof v.contactPhone !== 'string') return false;
  if (!Array.isArray(v.helps) || !v.helps.every((h) => typeof h === 'string')) return false;
  const result = validateSafetyPlan({
    contactName: v.contactName,
    contactPhone: v.contactPhone,
    helps: v.helps,
  });
  return (
    result.ok &&
    result.plan.contactName === v.contactName &&
    result.plan.contactPhone === v.contactPhone &&
    result.plan.helps.length === v.helps.length
  );
}
