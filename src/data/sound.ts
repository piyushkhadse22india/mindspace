import type { Dump } from '../domain/dump';
import { MAX_THOUGHTS } from '../domain/split';
import type { Thought } from './db';
import { DUMP_FIELDS, THOUGHT_FIELDS, type Check } from './fields';

/**
 * One damaged record must never take a screen down with it, let alone every other entry on that
 * screen, nor be left out of a backup while its words can still be read. A field that holds something
 * it can't is read as not given. What is stored stays as it is, until the entry is saved again.
 */
const EMPTY_THOUGHT = {
  influence: null,
  timing: null,
  intensity: null,
  outcome: null,
  tookSuggestion: null,
  stepDone: null,
  plannedFor: null,
  feeling: null,
  breathed: null,
  grounded: null,
  respondedAt: null,
  checkIn: null,
  checkInAt: null,
  offeredDays: null,
  offeredAt: null,
  forWorryTime: null,
  stepFor: null,
  // After the thoughts that still know their place.
  position: MAX_THOUGHTS - 1,
  createdAt: 0,
  updatedAt: 0,
} as const satisfies Partial<Thought>;

/** Still to be sorted, rather than sorted: that is the way that asks the safety question. */
const EMPTY_DUMP = {
  source: 'typed',
  status: 'unsorted',
  lighter: null,
  // Its date is lost: at the very end of History, where it can still be read or deleted.
  createdAt: 0,
} as const satisfies Partial<Dump>;

/** Words, or none where something else is stored. */
export const soundWords = (value: unknown): string => (typeof value === 'string' ? value : '');

function repaired<T extends object>(
  record: T,
  empty: Partial<T>,
  fields: Partial<Record<keyof T, Check>>,
): T {
  const bad = (Object.keys(empty) as (keyof T)[]).filter((f) => fields[f]?.(record[f]) === false);
  if (bad.length === 0) return record;
  return { ...record, ...Object.fromEntries(bad.map((f) => [f, empty[f]])) };
}

export const soundThought = (thought: Thought): Thought =>
  repaired<Thought>(thought, EMPTY_THOUGHT, THOUGHT_FIELDS);

export const soundDump = <T extends Dump>(dump: T): T =>
  repaired<T>(dump, EMPTY_DUMP as Partial<T>, DUMP_FIELDS as Partial<Record<keyof T, Check>>);
