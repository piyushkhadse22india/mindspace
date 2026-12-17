import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSealed, MIN_LOCK_ITERATIONS, WrongPasscodeError } from '../lib/appLockCrypto';
import {
  changePasscode,
  DamagedLockError,
  disableAppLock,
  enableAppLock,
  getLockProblem,
  getLockStatus,
  getPasscodePause,
  initLock,
  LockedError,
  lockNow,
  lockThisTab,
  PasscodePausedError,
  passcodeRetryDelayMs,
  sealField,
  unlock,
} from './appLock';
import { db } from './db';
import { saveDraft } from './drafts';
import { saveDump } from './dumps';
import { deleteEverything, eraseAfterForgottenPasscode, getHistory } from './history';
import { LockChangedError } from './lockGuard';
import { getSafetyPlan, saveSafetyPlan } from './safetyPlan';
import { chooseOutcome, saveThoughts } from './thoughts';

const ITER = MIN_LOCK_ITERATIONS;
const PASS = 'correct horse';
const PLAN = { contactName: 'Asha', contactPhone: '+919876543210', helps: ['Walk outside'] };

async function rawTexts(): Promise<string[]> {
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

/**
 * A second Mindspace tab: its own copy of the modules (own key and status), same storage. Its
 * error classes are its own copies too, so errors from it are matched by name.
 */
async function openSecondTab() {
  vi.resetModules();
  const lock = await import('./appLock');
  const { db: database } = await import('./db');
  await lock.initLock(database);
  return { lock, db: database };
}

describe('write guard', () => {
  it('refuses plain text while the lock is on', async () => {
    await enableAppLock(PASS, db, ITER);
    await expect(
      db.dumps.add({ text: 'plain', source: 'typed', status: 'unsorted', createdAt: 1 }),
    ).rejects.toBeInstanceOf(LockChangedError);
    expect(await db.dumps.count()).toBe(0);
  });

  it('refuses a sealed value while the lock is off', async () => {
    await enableAppLock(PASS, db, ITER);
    const sealed = await sealField(db, 'dumps.text', 'secret');
    await disableAppLock(PASS);
    await expect(
      db.dumps.add({ text: sealed, source: 'typed', status: 'unsorted', createdAt: 1 }),
    ).rejects.toBeInstanceOf(LockChangedError);
  });

  it('lets text that only starts with the prefix through, and unrelated updates of old rows', async () => {
    const id = await saveDump('enc1:not really sealed', 'typed');
    await saveThoughts(id, ['enc1:also not']);
    const [thought] = await db.thoughts.toArray();
    await chooseOutcome(thought?.id ?? -1, 'release', true);
    expect((await getHistory())[0]?.thoughts[0]?.outcome).toBe('release');
  });
});

describe('several tabs (SEC-6)', () => {
  afterEach(() => {
    vi.resetModules();
  });

  it('a seal-then-write that races with Turn off in another tab fails instead of leaving unreadable data', async () => {
    const tabA = { lock: { enableAppLock, disableAppLock }, db };
    await tabA.lock.enableAppLock(PASS, db, ITER);
    const tabB = await openSecondTab();
    await tabB.lock.unlock(PASS, tabB.db);
    expect(tabB.lock.getLockStatus()).toBe('unlocked');

    // Tab B seals a value for a save (what saveDump does before its transaction)...
    const sealed = await tabB.lock.sealField(tabB.db, 'dumps.text', 'written in tab B');
    // ...tab A turns the lock off in between...
    await tabA.lock.disableAppLock(PASS, db);
    // ...and tab B's write lands afterwards. It used to store ciphertext with no key anywhere.
    await expect(
      tabB.db.dumps.add({ text: sealed, source: 'typed', status: 'unsorted', createdAt: 1 }),
    ).rejects.toMatchObject({ name: 'LockChangedError' });
    expect((await rawTexts()).some(isSealed)).toBe(false);

    // Tab B hears that the lock is off and saves again, in plain text, as the person retries.
    await vi.waitFor(() => {
      expect(tabB.lock.getLockStatus()).toBe('disabled');
    });
    await tabB.lock.sealField(tabB.db, 'dumps.text', 'x').then((v) => {
      expect(v).toBe('x');
    });
    tabB.db.close();
  });

  it('a plain write that races with Turn on in another tab fails instead of staying plain', async () => {
    const tabB = await openSecondTab();
    const plain = await tabB.lock.sealField(tabB.db, 'dumps.text', 'written in tab B');
    expect(plain).toBe('written in tab B');
    await enableAppLock(PASS, db, ITER);
    await expect(
      tabB.db.dumps.add({ text: plain, source: 'typed', status: 'unsorted', createdAt: 1 }),
    ).rejects.toMatchObject({ name: 'LockChangedError' });
    await vi.waitFor(() => {
      expect(tabB.lock.getLockStatus()).toBe('locked');
    });
    tabB.db.close();
  });

  it('Lock now, Turn off and Erase everything reach the other tabs', async () => {
    await enableAppLock(PASS, db, ITER);
    const tabB = await openSecondTab();
    await tabB.lock.unlock(PASS, tabB.db);

    lockNow();
    await vi.waitFor(() => {
      expect(tabB.lock.getLockStatus()).toBe('locked');
    });
    // Both tabs have forgotten the key.
    await expect(saveDump('while locked', 'typed')).rejects.toBeInstanceOf(LockedError);
    await expect(tabB.lock.sealField(tabB.db, 'dumps.text', 'x')).rejects.toBeInstanceOf(
      tabB.lock.LockedError,
    );

    await unlock(PASS);
    await disableAppLock(PASS);
    await vi.waitFor(() => {
      expect(tabB.lock.getLockStatus()).toBe('disabled');
    });

    await enableAppLock(PASS, db, ITER);
    await vi.waitFor(() => {
      expect(tabB.lock.getLockStatus()).toBe('locked');
    });
    await tabB.lock.unlock(PASS, tabB.db);
    await deleteEverything(db, { keepSafetyPlan: false });
    await vi.waitFor(() => {
      expect(tabB.lock.getLockStatus()).toBe('disabled');
    });
    tabB.db.close();
  });

  it('auto-lock (this tab only) leaves a tab in use alone', async () => {
    await enableAppLock(PASS, db, ITER);
    const tabB = await openSecondTab();
    await tabB.lock.unlock(PASS, tabB.db);
    lockThisTab();
    expect(getLockStatus()).toBe('locked');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(tabB.lock.getLockStatus()).toBe('unlocked');
    tabB.db.close();
  });
});

describe('a write during Turn on (SEC-7)', () => {
  it('is sealed before Turn on finishes, not left plain until the next unlock', async () => {
    await saveDump('before turning on', 'typed');
    const original = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
    let injected = false;
    const spy = vi.spyOn(db, 'transaction').mockImplementation(((...args: unknown[]) => {
      // Just before the sealing transaction (after the snapshot), another save lands.
      if (!injected && args[0] === 'rw') {
        injected = true;
        return saveDraft('typed while turning on', false).then(() => original(...args));
      }
      return original(...args);
    }) as typeof db.transaction);

    await enableAppLock(PASS, db, ITER);
    spy.mockRestore();
    expect(injected).toBe(true);
    const raw = await rawTexts();
    expect(raw).toHaveLength(2);
    expect(raw.every(isSealed)).toBe(true);
  });
});

describe('wrong-passcode pause (SEC-8)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function missThreeTimes() {
    for (let i = 0; i < 3; i++) {
      await expect(unlock('wrong passcode')).rejects.toBeInstanceOf(WrongPasscodeError);
    }
  }

  it('never locks out: 1 s after three misses, doubling to 30 s at most', () => {
    expect([0, 1, 2].map(passcodeRetryDelayMs)).toEqual([0, 0, 0]);
    expect([3, 4, 5, 8, 50].map(passcodeRetryDelayMs)).toEqual([1000, 2000, 4000, 30_000, 30_000]);
  });

  it('survives a reload: a fresh tab is paused too, without even checking the passcode', async () => {
    await enableAppLock(PASS, db, ITER);
    lockNow();
    await missThreeTimes();
    expect(await getPasscodePause()).toBeGreaterThan(900);

    const reloaded = await openSecondTab();
    expect(reloaded.lock.getLockStatus()).toBe('locked');
    await expect(reloaded.lock.unlock(PASS, reloaded.db)).rejects.toMatchObject({
      name: 'PasscodePausedError',
    });
    expect(reloaded.lock.getLockStatus()).toBe('locked');
    reloaded.db.close();
  });

  it('ends after the delay, and a right passcode resets the count', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] });
    await enableAppLock(PASS, db, ITER);
    lockNow();
    await missThreeTimes();
    await expect(unlock(PASS)).rejects.toBeInstanceOf(PasscodePausedError);
    vi.advanceTimersByTime(1000);
    expect(await getPasscodePause()).toBe(0);
    await unlock(PASS);
    expect(getLockStatus()).toBe('unlocked');
    expect(await db.settings.get('passcodeAttempts')).toBeUndefined();
  });

  it('is never longer than the delay, even if the clock went backwards', async () => {
    await db.settings.put({
      key: 'passcodeAttempts',
      value: { failures: 4, lastFailureAt: Date.now() + 86_400_000 },
    });
    expect(await getPasscodePause()).toBe(2000);
  });

  it('applies to Change passcode and Turn off too, and their misses count', async () => {
    await enableAppLock(PASS, db, ITER);
    await expect(changePasscode('wrong 1', 'new passcode', db, ITER)).rejects.toBeInstanceOf(
      WrongPasscodeError,
    );
    await expect(disableAppLock('wrong 2')).rejects.toBeInstanceOf(WrongPasscodeError);
    await expect(changePasscode('wrong 3', 'new passcode', db, ITER)).rejects.toBeInstanceOf(
      WrongPasscodeError,
    );
    await expect(disableAppLock(PASS)).rejects.toBeInstanceOf(PasscodePausedError);
    await expect(changePasscode(PASS, 'new passcode', db, ITER)).rejects.toBeInstanceOf(
      PasscodePausedError,
    );
    expect(await db.settings.get('appLock')).toBeDefined();
  });
});

describe('a damaged lock record (SEC-14)', () => {
  async function damage() {
    await saveDump('saved before', 'typed');
    await enableAppLock(PASS, db, ITER);
    lockNow();
    await db.settings.put({ key: 'appLock', value: { version: 99 } });
  }

  it('is a clear locked state, never a silent "disabled" that can’t save', async () => {
    await damage();
    expect(await initLock()).toBe('locked');
    expect(getLockProblem()).toBe('damaged');
    await expect(unlock(PASS)).rejects.toBeInstanceOf(DamagedLockError);
    await expect(saveDump('new', 'typed')).rejects.toBeInstanceOf(LockedError);
    await expect(getHistory()).rejects.toBeInstanceOf(LockedError);
  });

  it('can be cleared with the forgot-passcode erase, which keeps the safety plan', async () => {
    await damage();
    await saveSafetyPlan(PLAN);
    await initLock();
    await eraseAfterForgottenPasscode();
    expect(getLockStatus()).toBe('disabled');
    expect(getLockProblem()).toBeNull();
    expect(await getSafetyPlan()).toEqual(PLAN);
    await saveDump('fresh start', 'typed');
    expect(await rawTexts()).toEqual(['fresh start']);
  });
});

describe('erasing and the safety plan (QA-6)', () => {
  it('the forgot-passcode erase (while locked) keeps the safety plan and nothing else', async () => {
    await saveDump('a worry', 'typed');
    await saveSafetyPlan(PLAN);
    await enableAppLock(PASS, db, ITER);
    lockNow();
    await deleteEverything();
    expect(await getSafetyPlan()).toEqual(PLAN);
    expect((await db.settings.toArray()).map((s) => s.key)).toEqual(['safetyPlan']);
    expect(await db.dumps.count()).toBe(0);
  });

  it('Delete everything on Your data (unlocked) removes the safety plan too', async () => {
    await saveSafetyPlan(PLAN);
    await enableAppLock(PASS, db, ITER);
    await deleteEverything();
    expect(await getSafetyPlan()).toBeNull();
    expect(await db.settings.count()).toBe(0);
  });

  it('can be told either way explicitly', async () => {
    await saveSafetyPlan(PLAN);
    await deleteEverything(db, { keepSafetyPlan: true });
    expect(await getSafetyPlan()).toEqual(PLAN);
    await deleteEverything(db, { keepSafetyPlan: false });
    expect(await getSafetyPlan()).toBeNull();
  });
});
