import { describe, expect, it } from 'vitest';
import {
  quickPicks,
  buildCalendarFile,
  CALENDAR_TITLE,
  describePlannedTime,
  escapeIcsText,
  foldIcsLine,
  isValidPlannedTime,
  quickPickTime,
  toDateTimeLocal,
} from './plan';

// Local-time constructor: months are 0-based. 2026-12-16 is a Wednesday.
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe('quickPickTime', () => {
  it('this evening is today at 19:00, or tomorrow once 19:00 has passed', () => {
    expect(quickPickTime('this-evening', local(2026, 12, 16, 10))).toEqual(local(2026, 12, 16, 19));
    expect(quickPickTime('this-evening', local(2026, 12, 16, 19))).toEqual(local(2026, 12, 17, 19));
    expect(quickPickTime('this-evening', local(2026, 12, 31, 23))).toEqual(local(2027, 1, 1, 19));
  });

  it('tomorrow morning is 09:00 the next day, across month ends', () => {
    expect(quickPickTime('tomorrow-morning', local(2026, 12, 16, 23, 59))).toEqual(
      local(2026, 12, 17, 9),
    );
    expect(quickPickTime('tomorrow-morning', local(2027, 2, 28, 8))).toEqual(local(2027, 3, 1, 9));
  });

  it('this weekend is the coming Saturday at 10:00', () => {
    expect(quickPickTime('this-weekend', local(2026, 12, 16, 12))).toEqual(local(2026, 12, 19, 10)); // Wed
    expect(quickPickTime('this-weekend', local(2026, 12, 19, 9))).toEqual(local(2026, 12, 19, 10)); // Sat early
    expect(quickPickTime('this-weekend', local(2026, 12, 19, 10))).toEqual(local(2026, 12, 26, 10)); // Sat late
    expect(quickPickTime('this-weekend', local(2026, 12, 20, 12))).toEqual(local(2026, 12, 26, 10)); // Sun
  });
});

describe('isValidPlannedTime', () => {
  it('accepts the future and the last minute, refuses the past and junk', () => {
    const now = 1_000_000_000;
    expect(isValidPlannedTime(now + 1, now)).toBe(true);
    expect(isValidPlannedTime(now - 30_000, now)).toBe(true);
    expect(isValidPlannedTime(now - 120_000, now)).toBe(false);
    expect(isValidPlannedTime(Number.NaN, now)).toBe(false);
  });
});

describe('describePlannedTime', () => {
  const now = local(2026, 12, 16, 10);
  it('names today and tomorrow, and the weekday beyond', () => {
    expect(describePlannedTime(local(2026, 12, 16, 19).getTime(), now, 'en-GB')).toBe(
      'Today at 19:00',
    );
    expect(describePlannedTime(local(2026, 12, 17, 9).getTime(), now, 'en-GB')).toBe(
      'Tomorrow at 9:00',
    );
    expect(describePlannedTime(local(2026, 12, 19, 10).getTime(), now, 'en-GB')).toBe(
      'Saturday 19 Dec at 10:00',
    );
  });
});

describe('toDateTimeLocal', () => {
  it('formats local time for a datetime-local input', () => {
    expect(toDateTimeLocal(local(2026, 1, 5, 7, 3))).toBe('2026-01-05T07:03');
  });
});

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

describe('quickPicks', () => {
  const labels = (now: Date) => quickPicks(now).map((p) => p.label);
  it('names each pick for the day it lands on (UX2-13)', () => {
    // Wednesday noon.
    expect(labels(new Date(2026, 11, 16, 12))).toEqual([
      'This evening',
      'Tomorrow morning',
      'This weekend',
    ]);
    // Wednesday 8 pm: the next 7 pm is tomorrow's.
    expect(labels(new Date(2026, 11, 16, 20))[0]).toBe('Tomorrow evening');
    // Saturday 8 am: still today. Saturday noon and Sunday: a week away.
    expect(labels(new Date(2026, 11, 19, 8))[2]).toBe('This weekend');
    expect(labels(new Date(2026, 11, 19, 12))[2]).toBe('Next weekend');
    expect(labels(new Date(2026, 11, 20, 9))[2]).toBe('Next weekend');
  });
});
