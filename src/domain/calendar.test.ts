import { describe, expect, it } from 'vitest';
import {
  buildCalendarFile,
  buildDailyReminder,
  CALENDAR_TITLE,
  escapeIcsText,
  foldIcsLine,
  REMINDER_TITLE,
} from './calendar';

describe('calendar file', () => {
  const start = new Date(Date.UTC(2026, 11, 17, 3, 30));
  const now = new Date(Date.UTC(2026, 11, 16, 10, 0, 5));
  const ics = buildCalendarFile(start, now, 'abc-123@mindspace');

  it('is a valid single-event calendar with UTC times and CRLF line ends', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('\r\nDTSTART:20261217T033000Z\r\n');
    expect(ics).toContain('\r\nDTSTAMP:20261216T100005Z\r\n');
    expect(ics).toContain('\r\nUID:abc-123@mindspace\r\n');
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/);
  });

  it('carries only the fixed title, never a thought (hazard H-13)', () => {
    expect(ics).toContain(`SUMMARY:${CALENDAR_TITLE}`);
    expect(buildCalendarFile.length).toBe(3); // no parameter for thought text exists
  });

  it('escapes text and folds long lines to 75 octets', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
    const folded = foldIcsLine(`DESCRIPTION:${'é'.repeat(80)}`);
    for (const line of folded.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(
      folded
        .split('\r\n')
        .slice(1)
        .every((l) => l.startsWith(' ')),
    ).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(`DESCRIPTION:${'é'.repeat(80)}`);
  });
});

describe('the daily worry time reminder (R26)', () => {
  const ics = buildDailyReminder(
    new Date(2026, 11, 16, 18, 30),
    new Date(Date.UTC(2026, 11, 16, 10, 0, 5)),
    'daily-1@mindspace',
  );

  it('repeats every day at the same local time, wherever the device is', () => {
    expect(ics).toContain('\r\nDTSTART:20261216T183000\r\n');
    expect(ics).toContain('\r\nRRULE:FREQ=DAILY\r\n');
    expect(ics).toContain('\r\nDURATION:PT15M\r\n');
  });

  it('says nothing about worry where others may see it (H-13)', () => {
    expect(ics).toContain(`SUMMARY:${REMINDER_TITLE}`);
    expect(ics).not.toMatch(/worry|worries|anxi|thought/i);
  });
});
