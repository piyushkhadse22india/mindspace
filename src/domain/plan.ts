import { formatClock } from './clock';
import { nextWorryTime } from './worryTime';

/** Plan: choosing a time to come back to a thought (spec M3). All times are local. */
type FixedPick = 'this-evening' | 'tomorrow-morning' | 'this-weekend';
/** Worry time is on offer only for people who have set one (PRD R26). */
export type QuickPick = 'worry-time' | FixedPick;

export interface QuickPickOption {
  value: QuickPick;
  label: string;
  /** A row of its own among the tiles. */
  wide?: boolean;
}

const FIXED_PICKS: readonly { value: FixedPick; label: string }[] = [
  { value: 'this-evening', label: 'This evening' },
  { value: 'tomorrow-morning', label: 'Tomorrow morning' },
  { value: 'this-weekend', label: 'This weekend' },
];

/**
 * The quick picks as they read right now: after 7 pm, "this evening" is tomorrow's (UX2-13). With a
 * worry time set, that comes first and says when it is: it is the person's own arrangement.
 */
export function quickPicks(now: Date, worryTime: number | null = null): readonly QuickPickOption[] {
  const today = startOfDay(now);
  const fixed = FIXED_PICKS.map((p) => {
    const days = Math.round((startOfDay(fixedPickTime(p.value, now)) - today) / 86_400_000);
    if (p.value === 'this-evening' && days > 0) return { ...p, label: 'Tomorrow evening' };
    // On a Saturday or Sunday the pick can only be a week away.
    if (p.value === 'this-weekend' && days >= 6) return { ...p, label: 'Next weekend' };
    return p;
  });
  if (worryTime === null) return fixed;
  // "Today at 6:00 pm" or "Tomorrow at 6:00 pm", inside a longer label.
  const when = describePlannedTime(nextWorryTime(worryTime, now).getTime(), now);
  const label = `Worry time, ${when.charAt(0).toLowerCase()}${when.slice(1)}`;
  return [{ value: 'worry-time', label, wide: true }, ...fixed];
}

const SATURDAY = 6;

function at(base: Date, addDays: number, hours: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + addDays);
  d.setHours(hours, 0, 0, 0);
  return d;
}

/** When a pick is for, or null once it is no longer on offer (worry time was switched off). */
export function quickPickTime(
  pick: QuickPick,
  now: Date,
  worryTime: number | null = null,
): Date | null {
  if (pick !== 'worry-time') return fixedPickTime(pick, now);
  return worryTime === null ? null : nextWorryTime(worryTime, now);
}

function fixedPickTime(pick: FixedPick, now: Date): Date {
  switch (pick) {
    case 'this-evening': {
      const today = at(now, 0, 19);
      return today > now ? today : at(now, 1, 19);
    }
    case 'tomorrow-morning':
      return at(now, 1, 9);
    case 'this-weekend': {
      const saturday = at(now, (SATURDAY - now.getDay() + 7) % 7, 10);
      return saturday > now ? saturday : at(saturday, 7, 10);
    }
  }
}

/** The end of every calendar here, 2100 in UTC: later times are refused, also in a backup. */
export const CALENDAR_END = 4_102_444_800_000;

/** A plan must be in the future; a minute of grace covers slow taps. */
export function isValidPlannedTime(time: number, now: number): boolean {
  return time > now - 60_000 && time < CALENDAR_END;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today at 7:00 pm", "Tomorrow at 9:00 am", or "Saturday 19 Dec at 10:00 am". */
export function describePlannedTime(time: number, now: Date, locale?: string): string {
  const when = new Date(time);
  const days = Math.round((startOfDay(when) - startOfDay(now)) / 86_400_000);
  const clock = formatClock(when, locale);
  if (days === 0) return `Today at ${clock}`;
  if (days === 1) return `Tomorrow at ${clock}`;
  const date = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    // Far enough away that the month alone could be the wrong year's.
    ...(days > 300 ? { year: 'numeric' } : {}),
  }).format(when);
  return `${date} at ${clock}`;
}

/** Value for <input type="datetime-local"> in local time, e.g. 2026-12-16T19:00. */
export function toDateTimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
