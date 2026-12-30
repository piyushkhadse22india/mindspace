import { THOUGHT_FIELDS } from './fields';
import type { Thought } from './db';

/**
 * One damaged record must never take a screen down with it, let alone every other entry on that
 * screen. A field that holds something it can't is read as not given. Only ever in memory: what is
 * stored stays as it is.
 */
const REPAIRABLE = [
  'influence',
  'timing',
  'intensity',
  'outcome',
  'tookSuggestion',
  'stepDone',
  'plannedFor',
  'feeling',
  'breathed',
  'grounded',
  'respondedAt',
  'checkIn',
  'checkInAt',
  'offeredDays',
  'offeredAt',
  'forWorryTime',
  'stepFor',
] as const satisfies readonly (keyof Thought)[];

/** Words, or none where something else is stored. */
export const soundWords = (value: unknown): string => (typeof value === 'string' ? value : '');

export function soundThought(thought: Thought): Thought {
  const bad = REPAIRABLE.filter((field) => !THOUGHT_FIELDS[field](thought[field]));
  if (bad.length === 0) return thought;
  return { ...thought, ...Object.fromEntries(bad.map((field) => [field, null])) };
}
