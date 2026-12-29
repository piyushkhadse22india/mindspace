import { describe, expect, it } from 'vitest';
import { RELEASE_START, releaseBack } from './release';

describe('releaseBack', () => {
  it('steps back one screen at a time and keeps the words', () => {
    const heard = { stage: 'heard', draft: 'You did your best.' } as const;
    const pretend = releaseBack(heard);
    expect(pretend).toEqual({ stage: 'pretend', draft: 'You did your best.' });
    expect(pretend && releaseBack(pretend)).toEqual({ stage: 'leaf', draft: 'You did your best.' });
  });

  it('leaves Release from its first screen', () => {
    expect(releaseBack(RELEASE_START)).toBeNull();
  });
});
