import {
  WrongPasscodeError,
  createAppLock,
  isAppLockRecord,
  isSealed,
  LOCK_ITERATIONS,
  openAppLock,
  openText,
  rewrapAppLock,
  sealText,
  type AppLockRecord,
} from '../lib/appLockCrypto';
import { db, type Draft, type MindspaceDB, type Thought } from './db';
import { LOCK_RECORD_KEY } from './lockGuard';
import type { Dump } from '../domain/dump';
import { soundDump, soundThought, soundWords } from './sound';

/**
 * App lock session (ADR 0009). Holds the unwrapped data key in memory only while unlocked,
 * and seals or opens the private text fields for the repositories.
 *
 * Private fields: dumps.text, drafts.text, thoughts.text, thoughts.step.
 * The settings table is never encrypted: the safety plan must stay readable while locked.
 *
 * Several tabs or windows can be open at once. Lock state changes are announced to the others
 * (SEC-6), and the write guard in lockGuard.ts makes sure a write that races with turning the
 * lock on or off fails instead of leaving the wrong form at rest.
 */
export type LockStatus = 'unknown' | 'disabled' | 'locked' | 'unlocked';
export type SealedField = 'dumps.text' | 'drafts.text' | 'thoughts.text' | 'thoughts.step';

const SETTING_KEY = LOCK_RECORD_KEY;
const ATTEMPTS_KEY = 'passcodeAttempts';

let key: CryptoKey | null = null;
let status: LockStatus = 'unknown';
let problem: LockProblem | null = null;
const listeners = new Set<() => void>();

function setStatus(next: LockStatus) {
  if (next === status) return;
  status = next;
  for (const listener of listeners) listener();
}

export function subscribeLock(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLockStatus(): LockStatus {
  return status;
}

/**
 * Why the lock can't be opened, when it can't (SEC-14). `damaged`: the stored lock record is
 * unreadable (corrupted, or written by a newer version), so no passcode can open it. The status is
 * then `locked`: nothing private is shown and nothing is written in plain text, and the lock
 * screen's erase option (which keeps the safety plan) is the way forward.
 */
export type LockProblem = 'damaged';

export function getLockProblem(): LockProblem | null {
  return problem;
}

/** Thrown by unlock when the lock record is damaged; only erasing can help (SEC-14). */
export class DamagedLockError extends Error {
  constructor() {
    super('The app lock record is damaged');
    this.name = 'DamagedLockError';
  }
}

/** Thrown when private data is read or written while Mindspace is locked. */
export class LockedError extends Error {
  constructor() {
    super('Mindspace is locked');
    this.name = 'LockedError';
  }
}

export async function getLockRecord(database: MindspaceDB = db): Promise<AppLockRecord | null> {
  const row = await database.settings.get(SETTING_KEY);
  return isAppLockRecord(row?.value) ? row.value : null;
}

/** The lock record, or why there isn't a usable one. Any row at all means the lock is on. */
async function readLockRecord(
  database: MindspaceDB,
): Promise<{ record: AppLockRecord } | { record: null; damaged: boolean }> {
  const row = await database.settings.get(SETTING_KEY);
  if (!row) return { record: null, damaged: false };
  return isAppLockRecord(row.value) ? { record: row.value } : { record: null, damaged: true };
}

/** Reads whether the lock is on. A fresh app start is always locked when it is. */
export async function initLock(database: MindspaceDB = db): Promise<LockStatus> {
  listenToOtherTabs();
  const read = await readLockRecord(database);
  if (read.record) {
    problem = null;
    setStatus(key ? 'unlocked' : 'locked');
  } else if (read.damaged) {
    // Safe state: treat as locked (nothing private shown or written in plain text) and say why.
    key = null;
    problem = 'damaged';
    setStatus('locked');
    notify();
  } else {
    key = null;
    problem = null;
    setStatus('disabled');
  }
  return status;
}

function notify() {
  for (const listener of listeners) listener();
}

/** Forgets the key immediately, here and in every other open Mindspace tab (Lock now). */
export function lockNow(): void {
  forgetKey();
  announce('locked');
}

/**
 * Forgets the key in this tab only. For auto-lock: a tab coming back after a long time away
 * shouldn't lock another tab the person is using right now (that one auto-locks on its own).
 */
export function lockThisTab(): void {
  forgetKey();
}

/** After everything was erased: no lock, no key. */
export function resetLockState(next: LockStatus = 'disabled'): void {
  key = null;
  problem = null;
  setStatus(next);
}

const eraseListeners = new Set<() => void>();

/**
 * Called in this tab when another one erased everything, before the lock state changes: anything
 * still on this screen must be dropped, not written back (SEC2-3).
 */
export function onErasedElsewhere(listener: () => void): () => void {
  listenToOtherTabs();
  eraseListeners.add(listener);
  return () => {
    eraseListeners.delete(listener);
  };
}

/** Called after Erase everything: no lock here, and other open tabs forget theirs too. */
export function forgetLockAfterErase(): void {
  resetLockState('disabled');
  announce('erased');
}

export async function unlock(passcode: string, database: MindspaceDB = db): Promise<void> {
  listenToOtherTabs();
  const read = await readLockRecord(database);
  if (!read.record) {
    if (read.damaged) throw new DamagedLockError();
    throw new Error('App lock is not on');
  }
  const record = read.record;
  key = await withPasscodeAttempt(database, () => openAppLock(record, passcode));
  problem = null;
  setStatus('unlocked');
  // Anything written in plain text while the lock was being turned on gets sealed now.
  await sealLeftovers(database).catch(() => undefined);
}

/* ---------- Other tabs and windows (SEC-6) ---------- */

/**
 * Lock state is per tab (the key lives in this tab's memory), so changes are announced on a
 * BroadcastChannel. The key itself is never shared: another tab that wants in unlocks itself.
 */
type LockEvent = 'locked' | 'enabled' | 'disabled' | 'erased';
const LOCK_EVENTS: readonly unknown[] = ['locked', 'enabled', 'disabled', 'erased'];
export const LOCK_CHANNEL = 'mindspace-lock';

let channel: BroadcastChannel | null | undefined;

function listenToOtherTabs(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(LOCK_CHANNEL) : null;
  if (channel) {
    channel.onmessage = (event: MessageEvent) => {
      if (LOCK_EVENTS.includes(event.data)) onOtherTab(event.data as LockEvent);
    };
    // Node (tests) would otherwise keep running for the open channel; browsers don't have unref.
    (channel as { unref?: () => void }).unref?.();
  }
  return channel;
}

function announce(event: LockEvent): void {
  try {
    listenToOtherTabs()?.postMessage(event);
  } catch {
    // Best effort: the write guard keeps data safe even if a message is lost.
  }
}

function forgetKey(): void {
  key = null;
  if (status === 'unlocked') setStatus('locked');
}

function onOtherTab(event: LockEvent): void {
  switch (event) {
    case 'locked':
      forgetKey();
      break;
    case 'enabled':
      // Turned on elsewhere: this tab has no key for it, so it is locked.
      key = null;
      problem = null;
      setStatus('locked');
      break;
    case 'erased':
      for (const listener of eraseListeners) listener();
      resetLockState('disabled');
      break;
    case 'disabled':
      resetLockState('disabled');
      break;
  }
}

/* ---------- Wrong-passcode pause (SEC-8) ---------- */

/**
 * No lockout (someone in distress must never be shut out, H-19), only a growing pause after 3
 * misses: 1 s, doubling to at most 30 s. The count lives in the settings table, so a reload or
 * another tab doesn't reset it, and it applies wherever the passcode is checked: unlock, Change
 * passcode and Turn off. It slows guessing in the app; it can't slow someone who copied the
 * browser's files (PBKDF2 does that), see the threat model.
 */
export function passcodeRetryDelayMs(failures: number): number {
  return failures < 3 ? 0 : Math.min(2 ** (failures - 3) * 1000, 30_000);
}

/** Thrown, without checking the passcode, while the pause after wrong passcodes runs. */
export class PasscodePausedError extends Error {
  constructor(readonly waitMs: number) {
    super('Too many wrong passcodes; wait before trying again');
    this.name = 'PasscodePausedError';
  }
}

interface PasscodeAttempts {
  failures: number;
  lastFailureAt: number;
}

function isPasscodeAttempts(value: unknown): value is PasscodeAttempts {
  const v = value as Partial<PasscodeAttempts> | null;
  return (
    typeof v === 'object' &&
    v !== null &&
    Number.isSafeInteger(v.failures) &&
    (v.failures ?? -1) >= 0 &&
    typeof v.lastFailureAt === 'number' &&
    Number.isFinite(v.lastFailureAt)
  );
}

async function readAttempts(database: MindspaceDB): Promise<PasscodeAttempts> {
  const row = await database.settings.get(ATTEMPTS_KEY);
  return isPasscodeAttempts(row?.value) ? row.value : { failures: 0, lastFailureAt: 0 };
}

/** The last miss in this tab, on the monotonic clock (immune to changes of the wall clock). */
let lastMissHere: { failures: number; at: number } | null = null;

/** Milliseconds until the passcode may be tried again; 0 when it may be tried now. */
export async function getPasscodePause(
  database: MindspaceDB = db,
  now: number = Date.now(),
): Promise<number> {
  const { failures, lastFailureAt } = await readAttempts(database);
  const delay = passcodeRetryDelayMs(failures);
  // Never longer than the delay itself, even if the wall clock went backwards.
  let wait = Math.min(delay, Math.max(0, lastFailureAt + delay - now));
  if (lastMissHere?.failures === failures) {
    wait = Math.min(wait, Math.max(0, lastMissHere.at + delay - performance.now()));
  }
  return wait;
}

/** How many wrong passcodes in a row so far (0 after a right one). */
export async function getPasscodeFailures(database: MindspaceDB = db): Promise<number> {
  return (await readAttempts(database)).failures;
}

async function withPasscodeAttempt<T>(
  database: MindspaceDB,
  attempt: () => Promise<T>,
): Promise<T> {
  const wait = await getPasscodePause(database);
  if (wait > 0) throw new PasscodePausedError(wait);
  try {
    const result = await attempt();
    lastMissHere = null;
    await database.settings.delete(ATTEMPTS_KEY).catch(() => undefined);
    return result;
  } catch (e) {
    if (e instanceof WrongPasscodeError) {
      await database
        .transaction('rw', database.settings, async () => {
          const { failures } = await readAttempts(database);
          const value: PasscodeAttempts = { failures: failures + 1, lastFailureAt: Date.now() };
          await database.settings.put({ key: ATTEMPTS_KEY, value });
          lastMissHere = { failures: value.failures, at: performance.now() };
        })
        .catch(() => undefined);
    }
    throw e;
  }
}

/* ---------- Field sealing for repositories ---------- */

/** The key to write with, null when the lock is off; throws if the lock is on but locked. */
async function writeKey(database: MindspaceDB): Promise<CryptoKey | null> {
  if (key) return key;
  if (await database.settings.get(SETTING_KEY)) throw new LockedError();
  return null;
}

export async function sealField(
  database: MindspaceDB,
  field: SealedField,
  value: string,
): Promise<string> {
  const k = await writeKey(database);
  return k ? sealText(k, field, value) : value;
}

/**
 * Opens a value with the key. "Sealed" means "opens with the key", not "has the prefix": a person
 * can type text that starts with `enc1:`. A prefixed value that doesn't open is treated as plain
 * text. (A tampered value then shows as unreadable characters; it never reveals anything and never
 * crashes a screen.)
 */
async function tryOpen(k: CryptoKey, field: SealedField, value: string): Promise<string | null> {
  if (!isSealed(value)) return null;
  try {
    return await openText(k, field, value);
  } catch {
    return null;
  }
}

export async function openField(field: SealedField, value: string): Promise<string> {
  if (!isSealed(value)) return value;
  if (!key) {
    // Only refuse while actually locked; with the lock off, prefixed text is just text.
    if (status === 'locked') throw new LockedError();
    return value;
  }
  return (await tryOpen(key, field, value)) ?? value;
}

export async function openDump<T extends Dump>(dump: T): Promise<T> {
  return { ...soundDump(dump), text: await openField('dumps.text', soundWords(dump.text)) };
}

export async function openDraft(draft: Draft): Promise<Draft> {
  return { ...draft, text: await openField('drafts.text', soundWords(draft.text)) };
}

export async function openThought(stored: Thought): Promise<Thought> {
  const thought = soundThought(stored);
  const step = soundWords(thought.step);
  return {
    ...thought,
    text: await openField('thoughts.text', soundWords(thought.text)),
    step: step ? await openField('thoughts.step', step) : null,
  };
}

/* ---------- Turning the lock on and off ---------- */

interface Snapshot {
  dumps: Dump[];
  drafts: Draft[];
  thoughts: Thought[];
}

async function snapshot(database: MindspaceDB): Promise<Snapshot> {
  return database.transaction('r', database.dumps, database.drafts, database.thoughts, async () => {
    const [dumps, drafts, thoughts] = await Promise.all([
      database.dumps.toArray(),
      database.drafts.toArray(),
      database.thoughts.toArray(),
    ]);
    return { dumps, drafts, thoughts };
  });
}

/**
 * Seals every plain-text private field. Crypto runs before the write transaction (an IndexedDB
 * transaction can't wait on Web Crypto); the write only replaces values that haven't changed since.
 */
async function sealAll(database: MindspaceDB, k: CryptoKey, before?: () => Promise<void>) {
  const snap = await snapshot(database);
  const sealedDumps = new Map<number, [string, string]>();
  const sealedDrafts = new Map<string, [string, string]>();
  const sealedThoughts = new Map<number, { text?: [string, string]; step?: [string, string] }>();

  for (const d of snap.dumps) {
    if (d.id !== undefined && (await tryOpen(k, 'dumps.text', d.text)) === null) {
      sealedDumps.set(d.id, [d.text, await sealText(k, 'dumps.text', d.text)]);
    }
  }
  for (const d of snap.drafts) {
    if ((await tryOpen(k, 'drafts.text', d.text)) === null)
      sealedDrafts.set(d.id, [d.text, await sealText(k, 'drafts.text', d.text)]);
  }
  for (const t of snap.thoughts) {
    if (t.id === undefined) continue;
    const entry: { text?: [string, string]; step?: [string, string] } = {};
    if ((await tryOpen(k, 'thoughts.text', t.text)) === null)
      entry.text = [t.text, await sealText(k, 'thoughts.text', t.text)];
    if (t.step !== null && (await tryOpen(k, 'thoughts.step', t.step)) === null) {
      entry.step = [t.step, await sealText(k, 'thoughts.step', t.step)];
    }
    if (entry.text || entry.step) sealedThoughts.set(t.id, entry);
  }

  await database.transaction(
    'rw',
    [database.dumps, database.drafts, database.thoughts, database.settings],
    async () => {
      // The lock record goes in first: the write guard only accepts sealed values once it exists.
      await before?.();
      // Rows that changed since the snapshot are left alone (returning false skips the write).
      await database.dumps.toCollection().modify((d) => {
        const s = d.id === undefined ? undefined : sealedDumps.get(d.id);
        if (!s || d.text !== s[0]) return false;
        d.text = s[1];
        return true;
      });
      await database.drafts.toCollection().modify((d) => {
        const s = sealedDrafts.get(d.id);
        if (!s || d.text !== s[0]) return false;
        d.text = s[1];
        return true;
      });
      await database.thoughts.toCollection().modify((t) => {
        const s = t.id === undefined ? undefined : sealedThoughts.get(t.id);
        let changed = false;
        if (s?.text && t.text === s.text[0]) {
          t.text = s.text[1];
          changed = true;
        }
        if (s?.step && t.step === s.step[0]) {
          t.step = s.step[1];
          changed = true;
        }
        return changed;
      });
    },
  );
}

async function sealLeftovers(database: MindspaceDB): Promise<void> {
  if (!key) return;
  await sealAll(database, key);
}

/**
 * Turns the lock on: creates the key, seals every private field, stores the wrapped key.
 *
 * A value written between the snapshot and the sealing transaction is still plain text, so a
 * second pass runs once the record is stored (SEC-7). From then on the write guard refuses plain
 * text, so nothing written later can stay unsealed either.
 */
export async function enableAppLock(
  passcode: string,
  database: MindspaceDB = db,
  iterations: number = LOCK_ITERATIONS,
): Promise<void> {
  listenToOtherTabs();
  if (await database.settings.get(SETTING_KEY)) throw new Error('App lock is already on');
  const { record, key: newKey } = await createAppLock(passcode, iterations);
  await sealAll(database, newKey, async () => {
    if (await database.settings.get(SETTING_KEY)) throw new Error('App lock is already on');
    await database.settings.put({ key: SETTING_KEY, value: record });
  });
  key = newKey;
  problem = null;
  setStatus('unlocked');
  announce('enabled');
  // The lock is on whatever happens here; a leftover is sealed again on the next unlock.
  await sealLeftovers(database).catch(() => undefined);
}

/** Turns the lock off with the passcode: opens every sealed field, then removes the wrapped key. */
export async function disableAppLock(passcode: string, database: MindspaceDB = db): Promise<void> {
  const record = await getLockRecord(database);
  if (!record) throw new Error('App lock is not on');
  const k = await withPasscodeAttempt(database, () => openAppLock(record, passcode));

  // Retry if something new was sealed while we were decrypting; never leave sealed data behind.
  for (let attempt = 0; attempt < 3; attempt++) {
    const snap = await snapshot(database);
    const plain = new Map<string, string>();
    // Prefixed values that don't open are plain text the person typed; keep them as they are.
    const remember = async (field: SealedField, value: string | null) => {
      if (value !== null && isSealed(value) && !plain.has(value)) {
        plain.set(value, (await tryOpen(k, field, value)) ?? value);
      }
    };
    for (const d of snap.dumps) await remember('dumps.text', d.text);
    for (const d of snap.drafts) await remember('drafts.text', d.text);
    for (const t of snap.thoughts) {
      await remember('thoughts.text', t.text);
      await remember('thoughts.step', t.step);
    }

    const known = (value: string | null) => value === null || !isSealed(value) || plain.has(value);
    const open = (value: string): string => (isSealed(value) ? (plain.get(value) ?? value) : value);
    const done = await database.transaction(
      'rw',
      [database.dumps, database.drafts, database.thoughts, database.settings],
      async () => {
        const [dumps, drafts, thoughts] = await Promise.all([
          database.dumps.toArray(),
          database.drafts.toArray(),
          database.thoughts.toArray(),
        ]);
        const allKnown =
          dumps.every((d) => known(d.text)) &&
          drafts.every((d) => known(d.text)) &&
          thoughts.every((t) => known(t.text) && known(t.step));
        if (!allKnown) return false;
        // The record goes first: the write guard only accepts plain text once it is gone.
        await database.settings.delete(SETTING_KEY);
        await database.dumps.toCollection().modify((d) => {
          if (open(d.text) === d.text) return false;
          d.text = open(d.text);
          return true;
        });
        await database.drafts.toCollection().modify((d) => {
          if (open(d.text) === d.text) return false;
          d.text = open(d.text);
          return true;
        });
        await database.thoughts.toCollection().modify((t) => {
          const text = open(t.text);
          const step = t.step === null ? null : open(t.step);
          if (text === t.text && step === t.step) return false;
          t.text = text;
          t.step = step;
          return true;
        });
        return true;
      },
    );
    if (done) {
      key = null;
      problem = null;
      setStatus('disabled');
      announce('disabled');
      return;
    }
  }
  throw new Error('Could not turn off app lock; please try again');
}

/** Changes the passcode: re-wraps the same data key; the data itself is untouched. */
export async function changePasscode(
  oldPasscode: string,
  newPasscode: string,
  database: MindspaceDB = db,
  iterations: number = LOCK_ITERATIONS,
): Promise<void> {
  const record = await getLockRecord(database);
  if (!record) throw new Error('App lock is not on');
  const next = await withPasscodeAttempt(database, () =>
    rewrapAppLock(record, oldPasscode, newPasscode, iterations),
  );
  await database.settings.put({ key: SETTING_KEY, value: next });
}
