import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { isSealed, MIN_LOCK_ITERATIONS, WrongPasscodeError } from '../lib/appLockCrypto';
import {
  changePasscode,
  disableAppLock,
  enableAppLock,
  getLockStatus,
  initLock,
  LockedError,
  lockNow,
  unlock,
} from './appLock';
import { exportBackup, restoreBackup } from './backup';
import { db } from './db';
import { loadDraft, saveDraft } from './drafts';
import { saveDump } from './dumps';
import { deleteEverything, getComingUp, getHistory } from './history';
import { saveResponse } from './responses';
import { getThoughts, saveThoughts } from './thoughts';

const ITER = MIN_LOCK_ITERATIONS;
const PASS = 'correct horse';

async function seed() {
  const dumpId = await saveDump('Slides for Monday. Rent is due.', 'typed');
  await saveThoughts(dumpId, ['Slides for Monday.', 'Rent is due.']);
  const [first] = await getThoughts(dumpId);
  if (first?.id === undefined) throw new Error('no thought');
  await saveResponse(first.id, { kind: 'act', step: 'Open the file', stepDone: false });
  await saveResponse(first.id, { kind: 'plan', plannedFor: Date.now() + 86_400_000 });
  await db.thoughts.update(first.id, { outcome: 'plan' });
  await saveDraft('half a thought', false);
  return dumpId;
}

/**
 * Writes straight to storage, past the write guard: what an older version (before the guard)
 * or someone editing the browser's files could have left behind.
 */
async function writeAroundGuard(dump: { text: string; createdAt: number }) {
  const raw = new Dexie('mindspace');
  await raw.open();
  await raw.table('dumps').add({ ...dump, source: 'typed', status: 'unsorted' });
  raw.close();
}

async function rawValues() {
  const [dumps, drafts, thoughts] = await Promise.all([
    db.dumps.toArray(),
    db.drafts.toArray(),
    db.thoughts.toArray(),
  ]);
  return [
    ...dumps.map((d) => d.text),
    ...drafts.map((d) => d.text),
    ...thoughts.flatMap((t) => [t.text, ...(t.step === null ? [] : [t.step])]),
  ];
}

describe('turning the lock on', () => {
  it('seals every private field at rest and keeps everything readable while unlocked', async () => {
    const dumpId = await seed();
    await enableAppLock(PASS, db, ITER);
    expect(getLockStatus()).toBe('unlocked');

    const raw = await rawValues();
    expect(raw).toHaveLength(5); // dump, draft, two thoughts, one step
    expect(raw.every(isSealed)).toBe(true);
    expect(JSON.stringify(await db.dumps.toArray())).not.toContain('Slides');

    expect((await getThoughts(dumpId)).map((t) => t.text)).toEqual([
      'Slides for Monday.',
      'Rent is due.',
    ]);
    expect((await getThoughts(dumpId))[0]?.step).toBe('Open the file');
    expect((await loadDraft())?.text).toBe('half a thought');
    expect((await getHistory())[0]?.dump.text).toBe('Slides for Monday. Rent is due.');
    expect((await getComingUp(new Date()))[0]?.text).toBe('Slides for Monday.');
  });

  it('seals new writes while unlocked', async () => {
    await enableAppLock(PASS, db, ITER);
    await seed();
    expect((await rawValues()).every(isSealed)).toBe(true);
  });

  it('refuses to turn on twice', async () => {
    await enableAppLock(PASS, db, ITER);
    await expect(enableAppLock(PASS, db, ITER)).rejects.toThrow();
  });
});

describe('locked', () => {
  it('refuses private reads and writes, and unlocks with the right passcode only', async () => {
    const dumpId = await seed();
    await enableAppLock(PASS, db, ITER);
    lockNow();
    expect(getLockStatus()).toBe('locked');
    await expect(getHistory()).rejects.toBeInstanceOf(LockedError);
    await expect(getThoughts(dumpId)).rejects.toBeInstanceOf(LockedError);
    await expect(saveDump('new', 'typed')).rejects.toBeInstanceOf(LockedError);
    await expect(saveDraft('new', false)).rejects.toBeInstanceOf(LockedError);

    await expect(unlock('wrong passcode')).rejects.toBeInstanceOf(WrongPasscodeError);
    expect(getLockStatus()).toBe('locked');
    await unlock(PASS);
    expect(getLockStatus()).toBe('unlocked');
    expect((await getThoughts(dumpId))[1]?.text).toBe('Rent is due.');
  });

  it('starts locked after a restart (key only in memory)', async () => {
    await enableAppLock(PASS, db, ITER);
    lockNow();
    expect(await initLock()).toBe('locked');
  });

  it('seals plain text left behind, on the next unlock', async () => {
    await enableAppLock(PASS, db, ITER);
    await writeAroundGuard({ text: 'written plain', createdAt: 1 });
    lockNow();
    await unlock(PASS);
    expect((await rawValues()).every(isSealed)).toBe(true);
  });
});

describe('passcode changes and turning the lock off', () => {
  it('changes the passcode without re-encrypting data', async () => {
    await seed();
    await enableAppLock(PASS, db, ITER);
    const before = await rawValues();
    await changePasscode(PASS, 'a new passcode', db, ITER);
    await expect(changePasscode('wrong one', 'whatever!', db, ITER)).rejects.toBeInstanceOf(
      WrongPasscodeError,
    );
    expect(await rawValues()).toEqual(before);
    lockNow();
    await expect(unlock(PASS)).rejects.toBeInstanceOf(WrongPasscodeError);
    await unlock('a new passcode');
    expect((await loadDraft())?.text).toBe('half a thought');
  });

  it('turns off with the passcode and leaves plain text, no key', async () => {
    await seed();
    await enableAppLock(PASS, db, ITER);
    await expect(disableAppLock('wrong passcode')).rejects.toBeInstanceOf(WrongPasscodeError);
    await disableAppLock(PASS);
    expect(getLockStatus()).toBe('disabled');
    expect((await rawValues()).some(isSealed)).toBe(false);
    expect(await db.settings.get('appLock')).toBeUndefined();
    expect((await getHistory())[0]?.thoughts[0]?.step).toBe('Open the file');
  });
});

describe('backups and erasing with the lock on', () => {
  it('exports plain text inside the backup encryption and seals restored records', async () => {
    await seed();
    await enableAppLock(PASS, db, ITER);
    const { file } = await exportBackup('backup passphrase', db, Date.now, MIN_LOCK_ITERATIONS);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    expect(await restoreBackup(file, 'backup passphrase')).toEqual({ added: 1, skipped: 0 });
    const raw = await rawValues();
    expect(raw.every(isSealed)).toBe(true);
    expect((await getHistory())[0]?.thoughts.map((t) => t.text)).toEqual([
      'Slides for Monday.',
      'Rent is due.',
    ]);
    // Restoring the same file again skips what is already here, comparing decrypted text.
    expect(await restoreBackup(file, 'backup passphrase')).toEqual({ added: 0, skipped: 1 });
  });

  it('erasing everything removes the lock and forgets the key', async () => {
    await seed();
    await enableAppLock(PASS, db, ITER);
    lockNow();
    await deleteEverything(db, { keepSafetyPlan: false });
    expect(getLockStatus()).toBe('disabled');
    expect(await db.settings.count()).toBe(0);
    await saveDump('fresh start', 'typed');
    expect((await db.dumps.toArray())[0]?.text).toBe('fresh start');
  });
});

describe('text that happens to start with the sealed prefix', () => {
  const literal = 'enc1:hello';

  it('saved with the lock off, then sealed on enable and read back exactly', async () => {
    const dumpId = await saveDump(literal, 'typed');
    await saveThoughts(dumpId, [literal]);
    await saveDraft(literal, false);
    expect((await getHistory())[0]?.dump.text).toBe(literal);

    await enableAppLock(PASS, db, ITER);
    const raw = await rawValues();
    expect(raw).toHaveLength(3);
    expect(raw.every((v) => v !== literal && isSealed(v))).toBe(true);
    expect((await getHistory())[0]?.dump.text).toBe(literal);
    expect((await getThoughts(dumpId))[0]?.text).toBe(literal);
    expect((await loadDraft())?.text).toBe(literal);

    await disableAppLock(PASS);
    expect(await rawValues()).toEqual([literal, literal, literal]);
  });

  it('saved while the lock is on, read back exactly', async () => {
    await enableAppLock(PASS, db, ITER);
    const dumpId = await saveDump(literal, 'typed');
    await saveThoughts(dumpId, [literal]);
    expect((await rawValues()).every((v) => v !== literal)).toBe(true);
    lockNow();
    await unlock(PASS);
    expect((await getThoughts(dumpId))[0]?.text).toBe(literal);
  });

  it('a prefixed value that does not open is shown as text, not thrown, and turning off keeps it', async () => {
    await enableAppLock(PASS, db, ITER);
    await writeAroundGuard({ text: 'enc1:AAAA:BBBB', createdAt: 1 });
    expect((await getHistory())[0]?.dump.text).toBe('enc1:AAAA:BBBB');
    await disableAppLock(PASS);
    expect((await db.dumps.toArray())[0]?.text).toBe('enc1:AAAA:BBBB');
  });
});
