/** Feeling words for Soothe (affect labelling). Kept short: choice overload is its own stress. */
export const FEELINGS = [
  'anxious',
  'overwhelmed',
  'scared',
  'sad',
  'lonely',
  'angry',
  'frustrated',
  'ashamed',
  'guilty',
  'hurt',
  'numb',
  'tired',
] as const;

export type Feeling = (typeof FEELINGS)[number];

export function isFeeling(value: unknown): value is Feeling {
  return typeof value === 'string' && (FEELINGS as readonly string[]).includes(value);
}

export const MAX_STEP_LENGTH = 200;
