import { describe, expect, it } from 'vitest';
import { MIN_LOCK_ITERATIONS } from '../lib/appLockCrypto';
import { MIN_ITERATIONS } from '../lib/backupCrypto';
import { enableAppLock, LockedError, lockNow, unlock } from './appLock';
import { exportBackup, parsePayload, restoreBackup } from './backup';
import {
  CheckInError,
  getDueCheckIn,
  isDueCheckIn,
  markOffered,
  OFFER_AGAIN_AFTER_MS,
  recordCheckIn,
  reschedulePlan,
  undoCheckIn,
} from './checkIns';
import { db } from './db';
import { saveDump } from './dumps';
import { getComingUp } from './history';
import { saveResponse } from './responses';
import { chooseOutcome, getThoughts, saveThoughts } from './thoughts';
import { decryptBackup, encryptBackup } from '../lib/backupCrypto';

const HOUR = 3_600_000;
const T0 = new Date(2026, 11, 16, 12, 0).getTime();
const PASS = 'a long enough passphrase';

/** One planned thought per text, planned `hours` after T0 (saved at T0). */
async function plan(text: string, hours: number): Promise<number> {
  const dumpId = await saveDump(text, 'typed', db, () => T0);
  await saveThoughts(dumpId, [text]);
  const [t] = await getThoughts(dumpId);
  if (t?.id === undefined) throw new Error('no thought');
  await chooseOutcome(t.id, 'plan', true);
  await saveResponse(t.id, { kind: 'plan', plannedFor: T0 + hours * HOUR }, db, () => T0);
  return t.id;
}

describe('isDueCheckIn', () => {
  const base = { outcome: 'plan' as const, plannedFor: 100, checkIn: null };
  it('is due once the planned time has come, until checked in', () => {
    expect(isDueCheckIn(base, 100)).toBe(true);
    expect(isDueCheckIn(base, 99)).toBe(false);
    expect(isDueCheckIn({ ...base, checkIn: 'done' }, 200)).toBe(false);
    expect(isDueCheckIn({ ...base, checkIn: 'rested' }, 200)).toBe(false);
    expect(isDueCheckIn({ ...base, outcome: 'act' }, 200)).toBe(false);
    expect(isDueCheckIn({ ...base, plannedFor: null }, 200)).toBe(false);
  });
});

describe('getDueCheckIn', () => {
  it('returns nothing when no plan is due', async () => {
    await plan('Call the bank', 5);
    expect(await getDueCheckIn(T0 + HOUR)).toBeNull();
  });

  it('returns the plan whose time came most recently, one at a time', async () => {
    await plan('Older one', 1);
    const latest = await plan('Latest one', 3);
    await plan('Not yet', 50);
    const due = await getDueCheckIn(T0 + 10 * HOUR);
    expect(due?.id).toBe(latest);
    expect(due?.text).toBe('Latest one');
  });

  it('waits a few hours after showing a card, and gives up on it after three days', async () => {
    await plan('Older one', 1);
    const id = await plan('Latest one', 2);
    const day = 24 * HOUR;
    const seen = T0 + 3 * HOUR;
    await markOffered(id, db, () => seen);
    // Nothing for a while, not even the other plan: one card is enough.
    expect(await getDueCheckIn(seen + HOUR)).toBeNull();
    expect((await getDueCheckIn(seen + OFFER_AGAIN_AFTER_MS))?.id).toBe(id);
    // The same day counts once.
    await markOffered(id, db, () => seen + OFFER_AGAIN_AFTER_MS);
    expect(await db.thoughts.get(id)).toMatchObject({ offeredDays: 1 });
    await markOffered(id, db, () => seen + day);
    await markOffered(id, db, () => seen + 2 * day);
    expect(await db.thoughts.get(id)).toMatchObject({ offeredDays: 3 });
    expect((await getDueCheckIn(seen + 3 * day))?.text).toBe('Older one');
    // A new time starts afresh.
    await reschedulePlan(id, seen + 4 * day, db, () => seen + 3 * day);
    expect((await getDueCheckIn(seen + 5 * day))?.id).toBe(id);
  });

  it('skips plans already checked in, and thoughts whose way out changed', async () => {
    const a = await plan('First', 2);
    const b = await plan('Second', 1);
    await recordCheckIn(a, 'done');
    expect((await getDueCheckIn(T0 + 10 * HOUR))?.id).toBe(b);
    await chooseOutcome(b, 'act', false);
    expect(await getDueCheckIn(T0 + 10 * HOUR)).toBeNull();
  });
});

// Safety: words about suicide or self-harm are never quoted back beside "Let it rest" (H-23).
describe('getDueCheckIn and the safety check', () => {
  it('passes over a thought that would trigger the safety check, and offers the next', async () => {
    const crisis = await plan('I want to die', 2);
    const next = await plan('Call the bank', 1);
    expect((await getDueCheckIn(T0 + 10 * HOUR))?.id).toBe(next);
    // The plan is left as it was: still in Coming up, not marked as handled.
    expect((await db.thoughts.get(crisis))?.checkIn ?? null).toBeNull();
    expect((await getComingUp(new Date(T0))).map((t) => t.id)).toContain(crisis);
  });

  it('passes over a harmless thought from an entry that would trigger it', async () => {
    const dumpId = await saveDump('Call the bank. I want to die.', 'typed', db, () => T0);
    await saveThoughts(dumpId, ['Call the bank', 'Feeling low']);
    const [t] = await getThoughts(dumpId);
    if (t?.id === undefined) throw new Error('no thought');
    await chooseOutcome(t.id, 'plan', true);
    await saveResponse(t.id, { kind: 'plan', plannedFor: T0 + HOUR }, db, () => T0);
    expect(await getDueCheckIn(T0 + 10 * HOUR)).toBeNull();
  });

  it('passes over a thought when another card in its entry was edited to such words', async () => {
    const dumpId = await saveDump('Call the bank. Bad day.', 'typed', db, () => T0);
    await saveThoughts(dumpId, ['Call the bank', 'I want to kill myself']);
    const [t] = await getThoughts(dumpId);
    if (t?.id === undefined) throw new Error('no thought');
    await chooseOutcome(t.id, 'plan', true);
    await saveResponse(t.id, { kind: 'plan', plannedFor: T0 + HOUR }, db, () => T0);
    expect(await getDueCheckIn(T0 + 10 * HOUR)).toBeNull();
  });
});

describe('recordCheckIn', () => {
  it('stores done or rested with the time, and keeps the first answer', async () => {
    const id = await plan('Email the tutor', 1);
    await recordCheckIn(id, 'rested', db, () => 42);
    await recordCheckIn(id, 'done', db, () => 43);
    expect(await db.thoughts.get(id)).toMatchObject({
      checkIn: 'rested',
      checkInAt: 42,
      plannedFor: T0 + HOUR,
      outcome: 'plan',
    });
  });

  it('returns the answer that stands, and Undo opens the plan again', async () => {
    const id = await plan('Email the tutor', 1);
    expect(await recordCheckIn(id, 'rested')).toBe('rested');
    expect(await recordCheckIn(id, 'done')).toBe('rested');
    expect(await reschedulePlan(id, T0 + 99 * HOUR, db, () => T0)).toBe('rested');
    expect((await db.thoughts.get(id))?.plannedFor).toBe(T0 + HOUR);
    await undoCheckIn(id);
    expect((await getDueCheckIn(T0 + 10 * HOUR))?.id).toBe(id);
    await expect(undoCheckIn(999)).rejects.toBeInstanceOf(CheckInError);
  });

  it('starts afresh when the thought is planned again', async () => {
    const id = await plan('Email the tutor', 1);
    await recordCheckIn(id, 'done');
    await saveResponse(id, { kind: 'plan', plannedFor: T0 + 5 * HOUR }, db, () => T0);
    expect((await getDueCheckIn(T0 + 10 * HOUR))?.id).toBe(id);
  });

  it('refuses unknown thoughts and values', async () => {
    await expect(recordCheckIn(999, 'done')).rejects.toBeInstanceOf(CheckInError);
    const id = await plan('x thought', 1);
    // @ts-expect-error: testing a value from outside the type system
    await expect(recordCheckIn(id, 'later')).rejects.toBeInstanceOf(CheckInError);
  });

  it('drops out of Coming up once checked in', async () => {
    const id = await plan('Book the dentist', 5);
    expect(await getComingUp(new Date(T0))).toHaveLength(1);
    await recordCheckIn(id, 'done');
    expect(await getComingUp(new Date(T0))).toHaveLength(0);
  });
});

describe('reschedulePlan', () => {
  it('moves only the planned time, so the plan comes back again later', async () => {
    const id = await plan('Sort the forms', 1);
    const before = await db.thoughts.get(id);
    const later = T0 + 30 * HOUR;
    await reschedulePlan(id, later, db, () => T0 + 2 * HOUR);
    const after = await db.thoughts.get(id);
    expect(after).toEqual({
      ...before,
      plannedFor: later,
      offeredDays: null,
      offeredAt: null,
      updatedAt: T0 + 2 * HOUR,
    });
    expect(await getDueCheckIn(T0 + 3 * HOUR)).toBeNull();
    expect((await getDueCheckIn(later))?.id).toBe(id);
  });

  it('refuses a time in the past and unknown thoughts', async () => {
    const id = await plan('Sort the forms', 1);
    await expect(reschedulePlan(id, T0, db, () => T0 + 2 * HOUR)).rejects.toBeInstanceOf(
      CheckInError,
    );
    await expect(reschedulePlan(999, T0 + 99 * HOUR, db, () => T0)).rejects.toBeInstanceOf(
      CheckInError,
    );
  });
});

describe('check-ins and Separate', () => {
  it('keep their check-in when the text is unchanged, and lose it with a new way out', async () => {
    const id = await plan('Same words', 1);
    await recordCheckIn(id, 'done', db, () => 7);
    const { dumpId } = (await db.thoughts.get(id)) ?? { dumpId: -1 };
    await saveThoughts(dumpId, ['Same words']);
    const [kept] = await getThoughts(dumpId);
    expect(kept).toMatchObject({ checkIn: 'done', checkInAt: 7 });
    await chooseOutcome(kept?.id ?? -1, 'plan', true);
    expect((await getThoughts(dumpId))[0]).toMatchObject({ checkIn: null, checkInAt: null });
  });
});

describe('check-ins with the app lock', () => {
  it('reads the due plan only while unlocked, and stores no new text', async () => {
    const id = await plan('A private plan', 1);
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    expect((await getDueCheckIn(T0 + 2 * HOUR))?.text).toBe('A private plan');
    lockNow();
    await expect(getDueCheckIn(T0 + 2 * HOUR)).rejects.toBeInstanceOf(LockedError);
    await unlock('correct horse');
    await recordCheckIn(id, 'done');
    await reschedulePlan(id, T0 + 99 * HOUR, db, () => T0);
    const stored = await db.thoughts.get(id);
    expect(stored?.text.startsWith('enc1:')).toBe(true);
    expect(stored?.checkIn).toBe('done');
  });
});

describe('check-ins in backups', () => {
  it('round-trip done and rested, with the lock on', async () => {
    const a = await plan('Done plan', 1);
    const b = await plan('Rested plan', 2);
    await plan('Open plan', 3);
    await recordCheckIn(a, 'done', db, () => 11);
    await recordCheckIn(b, 'rested', db, () => 12);
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);

    const { file } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    const payload = parsePayload(await decryptBackup(file, PASS));
    expect(payload.thoughts.map((t) => [t.text, t.checkIn, t.checkInAt])).toEqual(
      expect.arrayContaining([
        ['Done plan', 'done', 11],
        ['Rested plan', 'rested', 12],
        ['Open plan', null, null],
      ]),
    );

    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    expect(await restoreBackup(file, PASS)).toEqual({ added: 3, skipped: 0 });
    const restored = await db.thoughts.toArray();
    expect(restored.every((t) => t.text.startsWith('enc1:'))).toBe(true);
    expect(restored.map((t) => t.checkIn).sort()).toEqual(['done', null, 'rested'].sort());
  });

  it('keep which plans were left for worry time', async () => {
    const id = await plan('For six', 6);
    await plan('My own hour', 6);
    await reschedulePlan(id, T0 + 7 * HOUR, db, () => T0, { forWorryTime: true });
    const { file } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    await restoreBackup(file, PASS);
    const marks = (await db.thoughts.toArray()).map((t) => [t.text, t.forWorryTime]);
    expect(marks).toEqual(
      expect.arrayContaining([
        ['For six', true],
        ['My own hour', null],
      ]),
    );
  });

  it('restore old backups without the new fields, which then come back as due', async () => {
    const old = JSON.stringify({
      schemaVersion: 3,
      exportedAt: 1,
      dumps: [{ id: 1, text: 'Old plan', source: 'typed', status: 'sorted', createdAt: T0 }],
      thoughts: [
        {
          dumpId: 1,
          position: 0,
          text: 'Old plan',
          influence: 'yes',
          timing: 'later',
          intensity: null,
          outcome: 'plan',
          tookSuggestion: true,
          step: null,
          stepDone: null,
          plannedFor: T0 + HOUR,
          feeling: null,
          breathed: null,
          respondedAt: T0,
          createdAt: T0,
          updatedAt: T0,
        },
      ],
    });
    const file = await encryptBackup(old, PASS, MIN_ITERATIONS);
    expect(await restoreBackup(file, PASS)).toEqual({ added: 1, skipped: 0 });
    const [t] = await db.thoughts.toArray();
    expect(t?.checkIn).toBeUndefined();
    expect((await getDueCheckIn(T0 + 2 * HOUR))?.text).toBe('Old plan');
  });

  it('refuse a check-in value it does not know', () => {
    const bad = JSON.stringify({
      schemaVersion: 3,
      exportedAt: 1,
      dumps: [{ id: 1, text: 'x', source: 'typed', status: 'sorted', createdAt: 1 }],
      thoughts: [
        {
          dumpId: 1,
          position: 0,
          text: 'x',
          influence: null,
          timing: null,
          intensity: null,
          outcome: 'plan',
          tookSuggestion: null,
          step: null,
          stepDone: null,
          plannedFor: 5,
          feeling: null,
          breathed: null,
          respondedAt: null,
          checkIn: 'forgotten',
          checkInAt: 5,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });
    expect(() => parsePayload(bad)).toThrow(/invalid checkIn/);
  });
});
