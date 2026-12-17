import { validateDumpText, type DumpSource } from '../domain/dump';
import { sealField } from './appLock';
import { db, type MindspaceDB } from './db';
import { clearDraftFallback, settleDraftWrites } from './drafts';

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
  // A draft write already on its way must land before the draft is cleared, never after (UX-1).
  await settleDraftWrites();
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
  clearDraftFallback();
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

/**
 * Records the one-tap "Lighter than before?" answer for a sorted unload. Stays on the device.
 * Asked once (PRD R16): the first answer stays, so a double tap or a second visit can't change it.
 */
export async function recordLighter(
  dumpId: number,
  lighter: boolean,
  database: MindspaceDB = db,
): Promise<void> {
  await database.transaction('rw', database.dumps, async () => {
    const dump = await database.dumps.get(dumpId);
    if (!dump) throw new Error(`No dump ${String(dumpId)}`);
    if (typeof dump.lighter === 'boolean') return;
    await database.dumps.update(dumpId, { lighter });
  });
}

/** The "Lighter than before?" answer, or null if it hasn't been given. */
export async function getLighter(dumpId: number, database: MindspaceDB = db) {
  const dump = await database.dumps.get(dumpId);
  return typeof dump?.lighter === 'boolean' ? dump.lighter : null;
}
