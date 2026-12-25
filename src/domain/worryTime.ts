import { formatClock } from './clock';

/**
 * Worry time (PRD R26): one set time a day for what can wait. Putting a worry off to a time that
 * is already set aside ("worry postponement") is a well-studied way to worry less through the day.
 * Mindspace doesn't claim that it helps with sleep: the trials don't show that.
 *
 * Kept as minutes after midnight, local time, so it is the same time of day wherever the person is.
 */
export const DEFAULT_WORRY_TIME = 18 * 60;
export const EARLIEST_WORRY_TIME = 6 * 60;
/** So that it is over when night mode starts at 10 pm, and never the last thing before bed. */
export const LATEST_WORRY_TIME = 21 * 60;
/**
 * How long it can be started. The advice is about 15 minutes, but nothing here counts them: being
 * half an hour late must not mean missing it.
 */
const OPEN_FOR_MS = 60 * 60_000;

/** Whether a value, from the form or from storage, is a time that can be set. */
export function isWorryTime(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= EARLIEST_WORRY_TIME &&
    value <= LATEST_WORRY_TIME
  );
}

function worryTimeOn(day: Date, minutes: number, addDays = 0): Date {
  const [year, month, date] = [day.getFullYear(), day.getMonth(), day.getDate()];
  return new Date(year, month, date + addDays, Math.floor(minutes / 60), minutes % 60);
}

/** Today's, or tomorrow's once today's has started. */
export function nextWorryTime(minutes: number, now: Date): Date {
  const today = worryTimeOn(now, minutes);
  return today > now ? today : worryTimeOn(now, minutes, 1);
}

export function isWorryTimeNow(minutes: number | null, now: Date): boolean {
  if (minutes === null) return false;
  const since = now.getTime() - worryTimeOn(now, minutes).getTime();
  return since >= 0 && since < OPEN_FOR_MS;
}

/**
 * Where a plan left for the old worry time goes when that time changes: the same day at the new
 * time, or the next one if that has gone by. Null for a plan at any other time, which stays.
 */
export function movedWithWorryTime(
  plannedFor: number,
  from: number,
  to: number,
  now: Date,
): number | null {
  const day = new Date(plannedFor);
  if (from === to || plannedFor <= now.getTime()) return null;
  if (worryTimeOn(day, from).getTime() !== plannedFor) return null;
  const moved = worryTimeOn(day, to);
  // Moved to a time that has just begun: it is there right away.
  if (moved > now || isWorryTimeNow(to, now)) return moved.getTime();
  return nextWorryTime(to, now).getTime();
}

/** "6:00 pm". */
export function describeWorryTime(minutes: number, locale?: string): string {
  // Any day will do; a plain winter one.
  return formatClock(worryTimeOn(new Date(2026, 0, 15), minutes), locale);
}

/** Value for <input type="time">, e.g. "18:00". */
export function toTimeInput(minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Minutes after midnight from <input type="time">, or null while it is incomplete. */
export function fromTimeInput(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
