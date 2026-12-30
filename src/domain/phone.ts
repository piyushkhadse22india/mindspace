/** Digits only, with an optional leading + for international numbers; 3 to 15 digits (E.164 max). */
export const DIAL_PATTERN = /^\+?\d{3,15}$/;

/**
 * A number to dial, spaced for the eye, so a wrong digit is easier to spot (H-20, QA-13): an Indian
 * mobile or toll-free number as people write it, and any other long one in groups of three from the end.
 */
export function phoneForReading(dial: string): string {
  const indian = /^(\+91|0)?(\d{5})(\d{5})$/.exec(dial);
  if (indian) return indian.slice(1).filter(Boolean).join(' ');
  const tollFree = /^(1800)(\d{3})(\d{3,4})$/.exec(dial);
  if (tollFree) return tollFree.slice(1).join(' ');
  const [, plus = '', digits = ''] = /^(\+?)(\d+)$/.exec(dial) ?? [];
  if (digits.length < 7) return dial;
  return plus + digits.replace(/\B(?=(\d{3})+$)/g, ' ');
}
