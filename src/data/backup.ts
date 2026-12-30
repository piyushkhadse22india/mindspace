import { entryWords, MAX_DUMP_LENGTH, normaliseDumpText, type Dump } from '../domain/dump';
import { MAX_STEP_LENGTH } from '../domain/feelings';
import { MAX_THOUGHTS } from '../domain/split';
import {
  checkBackupFileSize,
  decryptBackup,
  encryptBackup,
  DEFAULT_ITERATIONS,
} from '../lib/backupCrypto';
import { openDump, openThought, sealField } from './appLock';
import { db, type MindspaceDB, type Thought } from './db';
import { DUMP_FIELDS, finite, int, isObject, THOUGHT_FIELDS, type Check } from './fields';

export const MAX_BACKUP_DUMPS = 20_000;
const SCHEMA_VERSION = 3;

interface Payload {
  schemaVersion: number;
  exportedAt: number;
  dumps: (Dump & { id: number })[];
  thoughts: Thought[];
}

export class BackupContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupContentError';
  }
}

export interface Backup {
  file: string;
  /** Entries too damaged to be in it, or not in it completely. */
  leftOut: number;
}

export async function exportBackup(
  passphrase: string,
  database: MindspaceDB = db,
  now: () => number = Date.now,
  iterations: number = DEFAULT_ITERATIONS,
): Promise<Backup> {
  // Backups hold plain text inside their own passphrase encryption (ADR 0008).
  const [sealedDumps, sealedThoughts] = await Promise.all([
    database.dumps.toArray(),
    database.thoughts.toArray(),
  ]);
  const [dumps, thoughts] = await Promise.all([
    Promise.all(sealedDumps.map(openDump)),
    Promise.all(sealedThoughts.map(openThought)),
  ]);
  // Its own words are lost, but its thoughts still hold them.
  const withWords = dumps.map((dump) => {
    if (dump.text) return dump;
    const own = thoughts.filter((t) => t.dumpId === dump.id && t.text);
    return { ...dump, text: entryWords(own.map((t) => t.text)) };
  });
  // What is still damaged is left out: restoring checks every record, and one that fails refuses the
  // whole file. The person is told.
  const payload: Payload = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now(),
    dumps: withWords.filter((d): d is BackupDump => passes(() => readDump(d))),
    thoughts: thoughts.filter((t) => passes(() => readThought(t))),
  };
  const kept = new Set<unknown>([...payload.dumps, ...payload.thoughts]);
  const incomplete = new Set([
    ...withWords.filter((d) => !kept.has(d)).map((d) => d.id),
    ...thoughts.filter((t) => !kept.has(t)).map((t) => t.dumpId),
  ]);
  const file = await encryptBackup(JSON.stringify(payload), passphrase, iterations);
  return { file, leftOut: incomplete.size };
}

/* ---------- Strict validation of restored records ---------- */

type BackupDump = Dump & { id: number };

function passes(read: () => unknown): boolean {
  try {
    read();
    return true;
  } catch {
    return false;
  }
}

/** Copies only known fields, after checking each one; anything else in the file is ignored. */
function pick(
  record: unknown,
  fields: Record<string, Check>,
  what: string,
): Record<string, unknown> {
  if (!isObject(record)) throw new BackupContentError(`A ${what} is not an object`);
  const out: Record<string, unknown> = {};
  for (const [key, check] of Object.entries(fields)) {
    if (!check(record[key])) throw new BackupContentError(`A ${what} has an invalid ${key}`);
    if (record[key] !== undefined) out[key] = record[key];
  }
  return out;
}

/**
 * Restored text goes through the same normalisation as a normal save (SEC-10): line endings,
 * control characters, surrounding space. It must still be non-empty and fit.
 */
function cleanText(value: string, max: number, what: string, field: string): string {
  const text = normaliseDumpText(value);
  if (text.length === 0 || text.length > max) {
    throw new BackupContentError(`A ${what} has an invalid ${field}`);
  }
  return text;
}

function readDump(record: unknown): BackupDump {
  const dump = pick(record, DUMP_FIELDS, 'unload') as unknown as BackupDump;
  return { ...dump, text: cleanText(dump.text, MAX_DUMP_LENGTH, 'unload', 'text') };
}

function readThought(record: unknown): Thought {
  const thought = pick(record, THOUGHT_FIELDS, 'thought') as unknown as Thought;
  const { step } = thought;
  return {
    ...thought,
    text: cleanText(thought.text, MAX_DUMP_LENGTH, 'thought', 'text'),
    step: step === null ? null : cleanText(step, MAX_STEP_LENGTH, 'thought', 'step'),
  };
}

export function parsePayload(json: string): Payload {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupContentError('The backup contents are not valid');
  }
  if (!isObject(raw) || !Array.isArray(raw.dumps) || !Array.isArray(raw.thoughts)) {
    throw new BackupContentError('The backup contents are not valid');
  }
  if (!int(raw.schemaVersion) || (raw.schemaVersion as number) > SCHEMA_VERSION) {
    throw new BackupContentError('This backup is from a newer version of Mindspace');
  }
  if (
    raw.dumps.length > MAX_BACKUP_DUMPS ||
    raw.thoughts.length > MAX_BACKUP_DUMPS * MAX_THOUGHTS
  ) {
    throw new BackupContentError('This backup is too large');
  }
  const dumps = raw.dumps.map(readDump);
  // Thoughts point at their unload by id, so two unloads with one id can't be told apart.
  if (new Set(dumps.map((d) => d.id)).size !== dumps.length) {
    throw new BackupContentError('Two unloads in the backup share an id');
  }
  const thoughts = raw.thoughts.map(readThought);
  return {
    schemaVersion: raw.schemaVersion as number,
    exportedAt: finite(raw.exportedAt) ? (raw.exportedAt as number) : 0,
    dumps,
    thoughts,
  };
}

const dumpKey = (d: Pick<Dump, 'createdAt' | 'text'>) => `${String(d.createdAt)}\u0000${d.text}`;

/**
 * Restores by merging: adds unloads (with their thoughts) that aren't already here.
 * Never overwrites or deletes. Returns how many unloads were added. Thoughts whose unload isn't
 * in the file are left out (an export can hold such orphans, so they don't fail the restore).
 */
export async function restoreBackup(
  fileText: string,
  passphrase: string,
  database: MindspaceDB = db,
): Promise<{ added: number; skipped: number }> {
  const payload = parsePayload(await decryptBackup(fileText, passphrase));

  // Decide what to add and seal it before the write transaction (Web Crypto can't run inside one).
  const existing = new Set(
    (await Promise.all((await database.dumps.toArray()).map(openDump))).map(dumpKey),
  );
  const toAdd: (Dump & { id: number })[] = [];
  let skipped = 0;
  for (const dump of payload.dumps) {
    if (existing.has(dumpKey(dump))) {
      skipped++;
      continue;
    }
    existing.add(dumpKey(dump));
    toAdd.push({ ...dump, text: await sealField(database, 'dumps.text', dump.text) });
  }
  const oldIds = new Set(toAdd.map((d) => d.id));
  const thoughtsToAdd: Thought[] = [];
  for (const t of payload.thoughts) {
    if (!oldIds.has(t.dumpId)) continue;
    thoughtsToAdd.push({
      ...t,
      text: await sealField(database, 'thoughts.text', t.text),
      step: t.step === null ? null : await sealField(database, 'thoughts.step', t.step),
    });
  }

  return database.transaction('rw', database.dumps, database.thoughts, async () => {
    const idMap = new Map<number, number>();
    for (const dump of toAdd) {
      const { id: oldId, ...rest } = dump;
      const newId = await database.dumps.add(rest);
      if (newId === undefined) throw new Error('Database did not return an id');
      idMap.set(oldId, newId);
    }
    const thoughts = thoughtsToAdd.flatMap((t) => {
      const newDumpId = idMap.get(t.dumpId);
      return newDumpId === undefined ? [] : [{ ...t, dumpId: newDumpId }];
    });
    await database.thoughts.bulkAdd(thoughts);
    return { added: toAdd.length, skipped };
  });
}

/**
 * Restores from a picked file. Checks the size before reading it, so a huge file picked by
 * mistake is refused without loading it (SEC-11).
 */
export async function restoreBackupFile(
  file: Blob,
  passphrase: string,
  database: MindspaceDB = db,
): Promise<{ added: number; skipped: number }> {
  checkBackupFileSize(file.size);
  return restoreBackup(await file.text(), passphrase, database);
}
