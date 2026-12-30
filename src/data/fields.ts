import { MAX_DUMP_LENGTH, type Dump } from '../domain/dump';
import { isFeeling, MAX_STEP_LENGTH } from '../domain/feelings';
import { CALENDAR_END } from '../domain/plan';
import { MAX_THOUGHTS } from '../domain/split';
import type { Thought } from './db';

/** What each stored field may hold: for records from a backup file, and for damaged ones (sound.ts). */
export type Check = (v: unknown) => boolean;
export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;
export const finite: Check = (v) => typeof v === 'number' && Number.isFinite(v);
export const int: Check = (v) => Number.isSafeInteger(v);
const text =
  (max: number): Check =>
  (v) =>
    typeof v === 'string' && v.length > 0 && v.length <= max;
const oneOf =
  (...values: unknown[]): Check =>
  (v) =>
    values.includes(v);
const nullable =
  (check: Check): Check =>
  (v) =>
    v === null || check(v);
const bool: Check = (v) => typeof v === 'boolean';
/** A time a calendar can show (1970 to 2100): anything else would break the screens (SEC2-9). */
const time: Check = (v) => finite(v) && (v as number) >= 0 && (v as number) < CALENDAR_END;
/** A field newer than some backups: absent, null, or valid. */
const optional =
  (check: Check): Check =>
  (v) =>
    v === undefined || v === null || check(v);

export const DUMP_FIELDS: Record<keyof Dump, Check> = {
  id: int,
  text: text(MAX_DUMP_LENGTH),
  source: oneOf('typed', 'voice', 'mixed'),
  status: oneOf('unsorted', 'sorted'),
  createdAt: time,
  // Optional: backups made before this field existed don't have it.
  lighter: optional(bool),
};

export const THOUGHT_FIELDS: Record<keyof Omit<Thought, 'id'>, Check> = {
  dumpId: int,
  position: (v) => int(v) && (v as number) >= 0 && (v as number) < MAX_THOUGHTS,
  text: text(MAX_DUMP_LENGTH),
  influence: nullable(oneOf('yes', 'a-little', 'no')),
  timing: nullable(oneOf('now', 'later')),
  intensity: nullable(oneOf('strong', 'manageable')),
  outcome: nullable(oneOf('act', 'plan', 'soothe', 'release')),
  tookSuggestion: nullable(bool),
  step: nullable(text(MAX_STEP_LENGTH)),
  stepDone: nullable(bool),
  plannedFor: nullable(time),
  feeling: nullable(isFeeling),
  breathed: nullable(bool),
  // Optional: backups made before grounding existed don't have it.
  grounded: (v) => v === undefined || v === null || typeof v === 'boolean',
  respondedAt: nullable(time),
  // Optional: backups made before the plan check-in (PRD R17) don't have these.
  checkIn: optional(oneOf('done', 'rested')),
  checkInAt: optional(time),
  offeredDays: optional((v) => int(v) && (v as number) >= 0),
  offeredAt: optional(time),
  forWorryTime: optional((v) => typeof v === 'boolean'),
  stepFor: optional(oneOf('act', 'plan', 'soothe', 'release')),
  createdAt: time,
  updatedAt: time,
};
