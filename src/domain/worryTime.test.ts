import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORRY_TIME,
  describeWorryTime,
  EARLIEST_WORRY_TIME,
  fromTimeInput,
  isWorryTime,
  isWorryTimeNow,
  movedWithWorryTime,
  LATEST_WORRY_TIME,
  nextWorryTime,
  toTimeInput,
} from './worryTime';
import { NIGHT_STARTS_HOUR } from './night';

const at = (day: number, h: number, min = 0, s = 0) => new Date(2026, 11, day, h, min, s);

describe('worry time (PRD R26)', () => {
  it('is a time of day between 6 am and 9 pm, and nothing else', () => {
    for (const ok of [EARLIEST_WORRY_TIME, DEFAULT_WORRY_TIME, LATEST_WORRY_TIME, 1000]) {
      expect(isWorryTime(ok)).toBe(true);
    }
    for (const bad of [359, 1261, 18.5, Number.NaN, '18:00', null, undefined, {}]) {
      expect(isWorryTime(bad)).toBe(false);
    }
  });

  it('is next today, or tomorrow once it has started', () => {
    expect(nextWorryTime(18 * 60, at(16, 17, 59))).toEqual(at(16, 18));
    expect(nextWorryTime(18 * 60, at(16, 18))).toEqual(at(17, 18));
    expect(nextWorryTime(18 * 60, at(31, 20))).toEqual(new Date(2027, 0, 1, 18));
  });

  it('can be started for an hour, so being late is fine', () => {
    const six = 18 * 60;
    expect(isWorryTimeNow(six, at(16, 17, 59, 59))).toBe(false);
    expect(isWorryTimeNow(six, at(16, 18))).toBe(true);
    expect(isWorryTimeNow(six, at(16, 18, 59, 59))).toBe(true);
    expect(isWorryTimeNow(six, at(16, 19))).toBe(false);
    expect(isWorryTimeNow(null, at(16, 18))).toBe(false);
  });

  it('is always over by the time night mode starts', () => {
    const nightStarts = at(16, NIGHT_STARTS_HOUR);
    expect(isWorryTimeNow(LATEST_WORRY_TIME, new Date(nightStarts.getTime() - 1))).toBe(true);
    expect(isWorryTimeNow(LATEST_WORRY_TIME, nightStarts)).toBe(false);
  });

  it('reads and writes the time field, and a person’s own way of writing times', () => {
    expect(toTimeInput(6 * 60 + 5)).toBe('06:05');
    expect(fromTimeInput('18:30')).toBe(18 * 60 + 30);
    expect(fromTimeInput('18:30:00')).toBe(18 * 60 + 30);
    for (const bad of ['', '24:00', '9:5', 'soon']) expect(fromTimeInput(bad)).toBeNull();
    expect(describeWorryTime(18 * 60, 'en-GB')).toBe('18:00');
    expect(describeWorryTime(18 * 60, 'en-IN')).toMatch(/^6:00/);
  });
});

describe('changing worry time', () => {
  const day = (d: number, h: number, min = 0) => new Date(2026, 11, d, h, min);
  const moved = (plan: Date, to: number, now: Date) => {
    const time = movedWithWorryTime(plan.getTime(), 18 * 60, to, now);
    return time === null ? null : new Date(time);
  };

  it('moves what was left for it, on the same day', () => {
    expect(moved(day(16, 18), 20 * 60, day(16, 12))).toEqual(day(16, 20));
    expect(moved(day(18, 18), 9 * 60, day(16, 12))).toEqual(day(18, 9));
  });

  it('goes to the next one when that has gone by, and is there at once when it has just begun', () => {
    expect(moved(day(16, 18), 9 * 60, day(16, 12))).toEqual(day(17, 9));
    expect(moved(day(16, 18), 16 * 60 + 30, day(16, 16, 50))).toEqual(day(16, 16, 30));
  });

  it('leaves other plans, and what is already due, where they are', () => {
    expect(moved(day(16, 19), 20 * 60, day(16, 12))).toBeNull();
    expect(moved(day(15, 18), 20 * 60, day(16, 12))).toBeNull();
    expect(moved(day(16, 18), 18 * 60, day(16, 12))).toBeNull();
  });
});
