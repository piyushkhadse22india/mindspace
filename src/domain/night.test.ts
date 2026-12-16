import { describe, expect, it } from 'vitest';
import { isNight, isNightSetting } from './night';

const at = (h: number, m: number) => new Date(2026, 11, 16, h, m);

describe('isNight', () => {
  it.each([
    [21, 59, false],
    [22, 0, true],
    [3, 0, true],
    [5, 59, true],
    [6, 0, false],
    [12, 0, false],
  ])('at %i:%i → %s', (h, m, expected) => {
    expect(isNight(at(h, m), 'auto')).toBe(expected);
  });

  it('is never night when switched off', () => {
    expect(isNight(at(23, 0), 'off')).toBe(false);
  });

  it('recognises valid settings only', () => {
    expect(isNightSetting('auto')).toBe(true);
    expect(isNightSetting('always')).toBe(false);
  });
});
