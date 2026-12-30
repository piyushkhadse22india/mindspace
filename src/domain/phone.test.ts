import { describe, expect, it } from 'vitest';
import { phoneForReading } from './phone';

describe('phoneForReading (QA-13)', () => {
  it.each([
    ['+919876543210', '+91 98765 43210'],
    ['09876543210', '0 98765 43210'],
    ['9876543210', '98765 43210'],
    ['18008914416', '1800 891 4416'],
    ['1234567', '1 234 567'],
    ['+442079460958', '+442 079 460 958'],
    ['14416', '14416'],
    ['112', '112'],
  ])('%s reads as %s', (dial, read) => {
    expect(phoneForReading(dial)).toBe(read);
    // Only spaces are added: what is dialled is what is shown.
    expect(read.replaceAll(' ', '')).toBe(dial);
  });
});
