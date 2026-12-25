/**
 * Calendar files (RFC 5545), made on the device and handed to the person's own calendar app.
 *
 * Fixed titles: no thought ever goes into a calendar, which may sync or be shared elsewhere (H-13).
 */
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

interface CalendarEvent {
  /** DTSTART's value: UTC for one moment, floating local time for something daily. */
  start: string;
  rule?: string;
  title: string;
  description: string;
}

function calendarFile(event: CalendarEvent, now: Date, uid: string): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mindspace//Mindspace//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toIcsUtc(now)}`,
    `DTSTART:${event.start}`,
    'DURATION:PT15M',
    ...(event.rule ? [`RRULE:${event.rule}`] : []),
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

/** One planned thought: a single event, with nothing about the thought. */
export function buildCalendarFile(start: Date, now: Date, uid: string): string {
  return calendarFile(
    { start: toIcsUtc(start), title: CALENDAR_TITLE, description: CALENDAR_DESCRIPTION },
    now,
    uid,
  );
}

/** Says nothing about worry: a calendar is often shared, or on show at work (H-13). */
export const REMINDER_TITLE = 'Mindspace: your 15 minutes';
const REMINDER_DESCRIPTION = 'Open Mindspace for the time you set aside.';

/** Local time with no zone ("floating"), so 6 pm stays 6 pm when clocks change or on a trip. */
function toIcsLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
    `T${pad(d.getHours())}${pad(d.getMinutes())}00`
  );
}

/** Worry time every day from `start` on (PRD R26). */
export function buildDailyReminder(start: Date, now: Date, uid: string): string {
  return calendarFile(
    {
      start: toIcsLocal(start),
      rule: 'FREQ=DAILY',
      title: REMINDER_TITLE,
      description: REMINDER_DESCRIPTION,
    },
    now,
    uid,
  );
}
