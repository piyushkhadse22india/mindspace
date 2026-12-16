import {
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
import type { Dump } from '../domain/dump';

/**
 * App lock session (ADR 0009). Holds the unwrapped data key in memory only while unlocked,
 * and seals or opens the private text fields for the repositories.
 *
 * Private fields: dumps.text, drafts.text, thoughts.text, thoughts.step.
 * The settings table is never encrypted: the safety plan must stay readable while locked.
 */
export type LockStatus = 'unknown' | 'disabled' | 'locked' | 'unlocked';
export type SealedField = 'dumps.text' | 'drafts.text' | 'thoughts.text' | 'thoughts.step';

const SETTING_KEY = 'appLock';

let key: CryptoKey | null = null;
let status: LockStatus = 'unknown';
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

/** Reads whether the lock is on. A fresh app start is always locked when it is. */
export async function initLock(database: MindspaceDB = db): Promise<LockStatus> {
  const record = await getLockRecord(database);
  if (!record) {
    key = null;
    setStatus('disabled');
  } else {
    setStatus(key ? 'unlocked' : 'locked');
  }
  return status;
}

/** Forgets the key immediately. */
export function lockNow(): void {
  key = null;
  if (status === 'unlocked') setStatus('locked');
}

/** After everything was erased: no lock, no key. */
export function resetLockState(next: LockStatus = 'disabled'): void {
  key = null;
  setStatus(next);
}

export async function unlock(passcode: string, database: MindspaceDB = db): Promise<void> {
  const record = await getLockRecord(database);
  if (!record) throw new Error('App lock is not on');
  key = await openAppLock(record, passcode);
  setStatus('unlocked');
  // Anything written in plain text while the lock was being turned on gets sealed now.
  await sealLeftovers(database).catch(() => undefined);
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
  return { ...dump, text: await openField('dumps.text', dump.text) };
}

export async function openDraft(draft: Draft): Promise<Draft> {
  return { ...draft, text: await openField('drafts.text', draft.text) };
}

export async function openThought(thought: Thought): Promise<Thought> {
  return {
    ...thought,
    text: await openField('thoughts.text', thought.text),
    step: thought.step === null ? null : await openField('thoughts.step', thought.step),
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
async function sealAll(database: MindspaceDB, k: CryptoKey, extra?: () => Promise<void>) {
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
      await database.dumps.toCollection().modify((d) => {
        const s = d.id === undefined ? undefined : sealedDumps.get(d.id);
        if (s && d.text === s[0]) d.text = s[1];
      });
      await database.drafts.toCollection().modify((d) => {
        const s = sealedDrafts.get(d.id);
        if (s && d.text === s[0]) d.text = s[1];
      });
      await database.thoughts.toCollection().modify((t) => {
        const s = t.id === undefined ? undefined : sealedThoughts.get(t.id);
        if (s?.text && t.text === s.text[0]) t.text = s.text[1];
        if (s?.step && t.step === s.step[0]) t.step = s.step[1];
      });
      await extra?.();
    },
  );
}

async function sealLeftovers(database: MindspaceDB): Promise<void> {
  if (!key) return;
  await sealAll(database, key);
}

/** Turns the lock on: creates the key, seals every private field, stores the wrapped key. */
export async function enableAppLock(
  passcode: string,
  database: MindspaceDB = db,
  iterations: number = LOCK_ITERATIONS,
): Promise<void> {
  if (await getLockRecord(database)) throw new Error('App lock is already on');
  const { record, key: newKey } = await createAppLock(passcode, iterations);
  await sealAll(database, newKey, async () => {
    await database.settings.put({ key: SETTING_KEY, value: record });
  });
  key = newKey;
  setStatus('unlocked');
}

/** Turns the lock off with the passcode: opens every sealed field, then removes the wrapped key. */
export async function disableAppLock(passcode: string, database: MindspaceDB = db): Promise<void> {
  const record = await getLockRecord(database);
  if (!record) throw new Error('App lock is not on');
  const k = await openAppLock(record, passcode);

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
        await database.dumps.toCollection().modify((d) => {
          d.text = open(d.text);
        });
        await database.drafts.toCollection().modify((d) => {
          d.text = open(d.text);
        });
        await database.thoughts.toCollection().modify((t) => {
          t.text = open(t.text);
          if (t.step !== null) t.step = open(t.step);
        });
        await database.settings.delete(SETTING_KEY);
        return true;
      },
    );
    if (done) {
      key = null;
      setStatus('disabled');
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
  const next = await rewrapAppLock(record, oldPasscode, newPasscode, iterations);
  await database.settings.put({ key: SETTING_KEY, value: next });
}
