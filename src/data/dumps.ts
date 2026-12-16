import { validateDumpText, type DumpSource } from '../domain/dump';
import { sealField } from './appLock';
import { db, type MindspaceDB } from './db';

export class DumpValidationError extends Error {
  constructor(readonly reason: 'empty' | 'too-long') {
    super(`Dump is ${reason}`);
    this.name = 'DumpValidationError';
  }
}

/** Saves a dump and clears the draft in one transaction, so a crash can't lose or duplicate it. */
export async function saveDump(
  rawText: string,
  source: DumpSource,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<number> {
  const result = validateDumpText(rawText);
  if (!result.ok) throw new DumpValidationError(result.reason);

  // Seal before the transaction: an IndexedDB transaction can't wait on Web Crypto.
  const text = await sealField(database, 'dumps.text', result.text);
  const id = await database.transaction('rw', database.dumps, database.drafts, async () => {
    const newId = await database.dumps.add({
      text,
      source,
      status: 'unsorted',
      createdAt: now(),
    });
    await database.drafts.delete('current');
    if (newId === undefined) throw new Error('Database did not return an id for the new dump');
    return newId;
  });
  void requestPersistentStorage();
  return id;
}

/** Asks the browser not to evict our data under storage pressure. Best effort. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !('storage' in navigator)) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** Records the one-tap "Lighter than before?" answer for a sorted unload. Stays on the device. */
export async function recordLighter(
  dumpId: number,
  lighter: boolean,
  database: MindspaceDB = db,
): Promise<void> {
  const updated = await database.dumps.update(dumpId, { lighter });
  if (updated === 0) throw new Error(`No dump ${String(dumpId)}`);
}
