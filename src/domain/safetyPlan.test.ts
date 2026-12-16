import { describe, expect, it } from 'vitest';
import { isSafetyPlan, normalisePhone, validateSafetyPlan } from './safetyPlan';

const input = (contactName: string, contactPhone: string, helps: string[] = []) => ({
  contactName,
  contactPhone,
  helps,
});

describe('normalisePhone', () => {
  it.each([
    ['98765 43210', '9876543210'],
    ['+91 (987) 654-3210', '+919876543210'],
    ['112', '112'],
  ])('%s → %s', (raw, expected) => {
    expect(normalisePhone(raw)).toBe(expected);
  });

  it.each(['12', '98765abc', '1234567890123456', '++91 123', '9876;javascript:alert(1)', ''])(
    'refuses %s',
    (raw) => {
      expect(normalisePhone(raw)).toBeNull();
    },
  );
});

describe('validateSafetyPlan (safety-critical)', () => {
  it('accepts a contact and things that help, normalising both', () => {
    expect(
      validateSafetyPlan(
        input('  Asha  didi ', '+91 98765 43210', [' Walk outside ', '', 'Call Mum']),
      ),
    ).toEqual({
      ok: true,
      plan: {
        contactName: 'Asha didi',
        contactPhone: '+919876543210',
        helps: ['Walk outside', 'Call Mum'],
      },
    });
  });

  it('accepts only a contact, or only things that help', () => {
    expect(validateSafetyPlan(input('Asha', '9876543210')).ok).toBe(true);
    expect(validateSafetyPlan(input('', '', ['Music'])).ok).toBe(true);
  });

  it('needs a name and a number together', () => {
    expect(validateSafetyPlan(input('Asha', ''))).toEqual({
      ok: false,
      errors: { contactPhone: 'Add their phone number.' },
    });
    expect(validateSafetyPlan(input('', '9876543210'))).toEqual({
      ok: false,
      errors: { contactName: 'Add their name.' },
    });
  });

  it('rejects an undiallable number, long text, too many items and an empty plan', () => {
    expect(validateSafetyPlan(input('Asha', 'call me')).ok).toBe(false);
    expect(validateSafetyPlan(input('A'.repeat(61), '9876543210')).ok).toBe(false);
    expect(validateSafetyPlan(input('', '', ['x'.repeat(121)])).ok).toBe(false);
    expect(validateSafetyPlan(input('', '', ['a', 'b', 'c', 'd'])).ok).toBe(false);
    expect(validateSafetyPlan(input(' ', ' ', [' ']))).toEqual({
      ok: false,
      errors: { plan: 'Add someone to call or something that helps.' },
    });
  });
});

describe('isSafetyPlan', () => {
  it('accepts a valid stored plan and rejects damaged ones', () => {
    expect(
      isSafetyPlan({ contactName: 'Asha', contactPhone: '9876543210', helps: ['Music'] }),
    ).toBe(true);
    expect(isSafetyPlan({ contactName: 'Asha', contactPhone: 'tel:evil', helps: [] })).toBe(false);
    expect(isSafetyPlan({ contactName: 'Asha', contactPhone: '98 76', helps: [] })).toBe(false);
    expect(isSafetyPlan({ contactName: '', contactPhone: '', helps: ['', 'x'] })).toBe(false);
    expect(isSafetyPlan({ contactName: 'Asha', contactPhone: '9876543210', helps: [1] })).toBe(
      false,
    );
    expect(isSafetyPlan(null)).toBe(false);
    expect(isSafetyPlan('plan')).toBe(false);
  });
});
