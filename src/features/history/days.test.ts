import { describe, expect, it } from 'vitest';
import { dayLabel, groupByDay } from './days';

const now = new Date(2026, 11, 16, 0, 30); // half past midnight
const at = (...parts: [number, number, number, number, number?]) => new Date(...parts).getTime();

describe('dayLabel', () => {
  it('names today and yesterday by the calendar, not by 24 hours', () => {
    expect(dayLabel(at(2026, 11, 16, 0, 5), now)).toBe('Today');
    expect(dayLabel(at(2026, 11, 15, 23, 59), now)).toBe('Yesterday');
    expect(dayLabel(at(2026, 11, 15, 0, 0), now)).toBe('Yesterday');
  });

  it('gives a date before that, with the year only when it is another one', () => {
    // Whether a comma follows the weekday depends on the runtime's locale data.
    expect(dayLabel(at(2026, 11, 14, 23, 59), now, 'en-GB')).toMatch(/^Monday,? 14 December$/);
    expect(dayLabel(at(2025, 11, 30, 9), now, 'en-GB')).toMatch(/^Tuesday,? 30 December 2025$/);
  });
});

describe('groupByDay', () => {
  it('puts each item under its day and keeps the order', () => {
    const times = [
      at(2026, 11, 16, 0, 20),
      at(2026, 11, 16, 0, 10),
      at(2026, 11, 15, 22),
      at(2026, 11, 14, 8),
    ];
    const days = groupByDay(times, (t) => t, now, 'en-GB');
    expect(days.map((d) => d.label.replace(',', ''))).toEqual([
      'Today',
      'Yesterday',
      'Monday 14 December',
    ]);
    expect(days.flatMap((d) => d.items)).toEqual(times);
    expect(groupByDay([], (t: number) => t, now)).toEqual([]);
  });
});
