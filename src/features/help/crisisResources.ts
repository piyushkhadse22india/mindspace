import { DIAL_PATTERN } from '../../domain/phone';

/**
 * Crisis resources shown on the Help now screen.
 *
 * SAFETY-CRITICAL DATA. Every change needs a second reviewer and a re-check of the
 * source listed beside it. See docs/safety/clinical-safety.md (hazard H-01).
 * Last verified: 2026-12-15.
 */
export interface CrisisLine {
  id: string;
  name: string;
  description: string;
  /** Number as people dial it, shown as text so it works even where tel: links don't. */
  display: string;
  /** Digits only, used to build the tel: link. */
  dial: string;
  alternative?: { display: string; dial: string };
  source: string;
}

export interface CrisisRegion {
  region: string;
  emergency: CrisisLine;
  lines: CrisisLine[];
}

export const INDIA: CrisisRegion = {
  region: 'IN',
  emergency: {
    id: 'in-112',
    name: 'Emergency',
    description: 'Police, ambulance and fire, anywhere in India.',
    display: '112',
    dial: '112',
    source: 'https://112.gov.in/',
  },
  lines: [
    {
      id: 'in-tele-manas',
      name: 'Tele-MANAS',
      description:
        'Free mental health support from the Government of India. 24 hours, every day, in many Indian languages.',
      display: '14416',
      dial: '14416',
      alternative: { display: '1-800-891-4416', dial: '18008914416' },
      source: 'https://telemanas.mohfw.gov.in/',
    },
  ],
};

export function telHref(dial: string): string {
  if (!DIAL_PATTERN.test(dial)) throw new Error(`Invalid phone number: ${dial}`);
  return `tel:${dial}`;
}
