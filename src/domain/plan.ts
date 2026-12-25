/** Plan: choosing a time to come back to a thought (spec M3). All times are local. */
export type QuickPick = 'this-evening' | 'tomorrow-morning' | 'this-weekend';

export const QUICK_PICKS: readonly { value: QuickPick; label: string }[] = [
  { value: 'this-evening', label: 'This evening' },
  { value: 'tomorrow-morning', label: 'Tomorrow morning' },
  { value: 'this-weekend', label: 'This weekend' },
];

/** The quick picks as they read right now: after 7 pm, "this evening" is tomorrow's (UX2-13). */
export function quickPicks(now: Date): readonly { value: QuickPick; label: string }[] {
  const today = startOfDay(now);
  return QUICK_PICKS.map((p) => {
    const days = Math.round((startOfDay(quickPickTime(p.value, now)) - today) / 86_400_000);
    if (p.value === 'this-evening' && days > 0) return { ...p, label: 'Tomorrow evening' };
    // On a Saturday or Sunday the pick can only be a week away.
    if (p.value === 'this-weekend' && days >= 6) return { ...p, label: 'Next weekend' };
    return p;
  });
}

const SATURDAY = 6;

function at(base: Date, addDays: number, hours: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + addDays);
  d.setHours(hours, 0, 0, 0);
  return d;
}

export function quickPickTime(pick: QuickPick, now: Date): Date {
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

/** A plan must be in the future; a minute of grace covers slow taps. */
export function isValidPlannedTime(time: number, now: number): boolean {
  return Number.isFinite(time) && time > now - 60_000;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today at 7:00 pm", "Tomorrow at 9:00 am", or "Saturday 19 Dec at 10:00 am". */
export function describePlannedTime(time: number, now: Date, locale?: string): string {
  const when = new Date(time);
  const days = Math.round((startOfDay(when) - startOfDay(now)) / 86_400_000);
  const clock = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(
    when,
  );
  if (days === 0) return `Today at ${clock}`;
  if (days === 1) return `Tomorrow at ${clock}`;
  const date = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(when);
  return `${date} at ${clock}`;
}

/** Value for <input type="datetime-local"> in local time, e.g. 2026-12-16T19:00. */
export function toDateTimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ---------- Calendar file (RFC 5545) ---------- */

/** Fixed title: the thought itself never goes into a calendar, which may sync elsewhere (H-13). */
export const CALENDAR_TITLE = 'Mindspace: come back to a thought';
const CALENDAR_DESCRIPTION =
  'Open Mindspace to see what you planned. Your thought stays on your device.';

export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsUtc(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** Folds a content line to at most 75 octets, as RFC 5545 requires. */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  for (const ch of line) {
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (encoder.encode(current + ch).length > limit) {
      out.push(current);
      current = ch;
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out.join('\r\n ');
}

export function buildCalendarFile(start: Date, now: Date, uid: string): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mindspace//Mindspace//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toIcsUtc(now)}`,
    `DTSTART:${toIcsUtc(start)}`,
    'DURATION:PT15M',
    `SUMMARY:${escapeIcsText(CALENDAR_TITLE)}`,
    `DESCRIPTION:${escapeIcsText(CALENDAR_DESCRIPTION)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
