import { describe, expect, it } from 'vitest';
import {
  CALENDAR_END,
  quickPicks,
  describePlannedTime,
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

  it('refuses what a backup would refuse later, so no plan is ever left out of one (REV8-13)', () => {
    const now = Date.UTC(2026, 11, 16);
    expect(isValidPlannedTime(CALENDAR_END - 1, now)).toBe(true);
    expect(isValidPlannedTime(CALENDAR_END, now)).toBe(false);
    expect(isValidPlannedTime(Number.POSITIVE_INFINITY, now)).toBe(false);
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

  it('names the year once the month alone could be the wrong one', () => {
    expect(describePlannedTime(local(2027, 6, 19, 10).getTime(), now, 'en-GB')).not.toContain(
      '2027',
    );
    expect(describePlannedTime(local(2028, 6, 19, 10).getTime(), now, 'en-GB')).toContain('2028');
  });
});

describe('toDateTimeLocal', () => {
  it('formats local time for a datetime-local input', () => {
    expect(toDateTimeLocal(local(2026, 1, 5, 7, 3))).toBe('2026-01-05T07:03');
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

  it('puts worry time first, with its day and time, once one is set (R26)', () => {
    const six = 18 * 60;
    const first = (now: Date) => quickPicks(now, six)[0];
    expect(quickPicks(new Date(2026, 11, 16, 12), six).map((p) => p.value)).toEqual([
      'worry-time',
      'this-evening',
      'tomorrow-morning',
      'this-weekend',
    ]);
    expect(first(new Date(2026, 11, 16, 12))).toMatchObject({ wide: true });
    expect(first(new Date(2026, 11, 16, 12))?.label).toMatch(/^Worry time, today at 6:00/);
    // Once it has started, "worry time" is the next one: this one is happening.
    expect(first(new Date(2026, 11, 16, 18))?.label).toMatch(/^Worry time, tomorrow at 6:00/);
  });
});

describe('quickPickTime with a worry time (R26)', () => {
  it('is the next one, and nothing once it is switched off', () => {
    const now = local(2026, 12, 31, 20);
    expect(quickPickTime('worry-time', now, 18 * 60 + 30)).toEqual(local(2027, 1, 1, 18, 30));
    expect(quickPickTime('worry-time', now, null)).toBeNull();
  });
});
