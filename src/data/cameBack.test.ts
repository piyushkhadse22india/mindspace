import { describe, expect, it } from 'vitest';
import { MIN_LOCK_ITERATIONS } from '../lib/appLockCrypto';
import type { Outcome } from '../domain/routing';
import { enableAppLock, LockedError, lockNow } from './appLock';
import { getCameBack } from './cameBack';
import { db } from './db';
import { saveDump } from './dumps';
import { chooseOutcome, getThoughts, saveThoughts } from './thoughts';

let clock = 1_000;

/** One entry, its thoughts and their ways out; entries made later get later times. */
async function entry(thoughts: [string, Outcome | null][]): Promise<number> {
  clock += 1_000;
  const dumpId = await saveDump(thoughts.map(([t]) => t).join(' '), 'typed', db, () => clock);
  await saveThoughts(
    dumpId,
    thoughts.map(([t]) => t),
  );
  const saved = await getThoughts(dumpId);
  for (const [i, [, outcome]] of thoughts.entries()) {
    const id = saved[i]?.id;
    if (outcome && id !== undefined) await chooseOutcome(id, outcome, true);
  }
  return dumpId;
}

describe('getCameBack', () => {
  it('finds the latest close match from an earlier entry, with its way out', async () => {
    await entry([['Worried the rent is due on Friday', 'act']]);
    await entry([['Rent due Friday again, worried', 'plan']]);
    await entry([['Friend seemed upset with me', 'release']]);
    const now = await entry([
      ['The rent is due Friday and I am worried', 'plan'],
      ['Need to buy milk', 'act'],
    ]);
    expect(await getCameBack(now)).toEqual({
      earlierText: 'Rent due Friday again, worried',
      outcome: 'plan',
    });
  });

  it('is null for a first entry, for unrelated entries and for an unknown id', async () => {
    const first = await entry([['Presentation on Monday, no slides yet', 'act']]);
    expect(await getCameBack(first)).toBeNull();
    const second = await entry([['Sister birthday present forgotten', 'act']]);
    expect(await getCameBack(second)).toBeNull();
    expect(await getCameBack(9_999)).toBeNull();
  });

  it('never looks at later entries or at earlier thoughts without a way out', async () => {
    await entry([['Presentation Monday no slides', null]]);
    const now = await entry([['Presentation Monday no slides yet', 'act']]);
    await entry([['Presentation Monday no slides', 'release']]);
    expect(await getCameBack(now)).toBeNull();
  });

  it('is off when the entry would trigger the safety check', async () => {
    await entry([['Exams next week and I cannot sleep', 'soothe']]);
    const now = await entry([
      ['Exams next week and I cannot sleep', 'soothe'],
      ['I want to die', 'soothe'],
    ]);
    expect(await getCameBack(now)).toBeNull();
  });

  it('never quotes back an earlier entry that would trigger the safety check', async () => {
    await entry([
      ['Exams next week and I cannot sleep', 'soothe'],
      ['sometimes I think about suicide', 'soothe'],
    ]);
    const now = await entry([['Exams next week and I cannot sleep', 'soothe']]);
    expect(await getCameBack(now)).toBeNull();
  });

  it('works with the app lock on, and only while unlocked', async () => {
    await entry([['Worried the rent is due on Friday', 'act']]);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    const before = await db.thoughts.toArray();
    expect(await getCameBack(now)).toEqual({
      earlierText: 'Worried the rent is due on Friday',
      outcome: 'act',
    });
    // Nothing new is stored: the texts were opened in memory only.
    expect(await db.thoughts.toArray()).toEqual(before);
    expect(await db.settings.count()).toBe(2); // welcomed + the lock record
    lockNow();
    await expect(getCameBack(now)).rejects.toBeInstanceOf(LockedError);
  });
});
