import type { Dump } from '../domain/dump';
import type { Outcome } from '../domain/routing';
import { openDump, openThought, resetLockState } from './appLock';
import { db, type MindspaceDB, type Thought } from './db';

export interface HistoryEntry {
  dump: Dump & { id: number };
  thoughts: Thought[];
}

/** Every unload with its thoughts, newest first. */
export async function getHistory(database: MindspaceDB = db): Promise<HistoryEntry[]> {
  // Read everything first, then decrypt: keeps live-query tracking intact.
  const [sealedDumps, sealedThoughts] = await Promise.all([
    database.dumps.orderBy('createdAt').reverse().toArray(),
    database.thoughts.toArray(),
  ]);
  const [dumps, thoughts] = await Promise.all([
    Promise.all(sealedDumps.map(openDump)),
    Promise.all(sealedThoughts.map(openThought)),
  ]);
  const byDump = new Map<number, Thought[]>();
  for (const t of thoughts) {
    const list = byDump.get(t.dumpId) ?? [];
    list.push(t);
    byDump.set(t.dumpId, list);
  }
  return dumps
    .filter((d): d is Dump & { id: number } => d.id !== undefined)
    .map((dump) => ({
      dump,
      thoughts: (byDump.get(dump.id) ?? []).sort((a, b) => a.position - b.position),
    }));
}

/** The Later list: planned thoughts from the start of today onwards, soonest first. */
export async function getComingUp(now: Date, database: MindspaceDB = db): Promise<Thought[]> {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const planned = await database.thoughts
    .where('plannedFor')
    .aboveOrEqual(startOfToday)
    .sortBy('plannedFor');
  return Promise.all(planned.map(openThought));
}

export async function changeOutcome(
  thoughtId: number,
  outcome: Outcome,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  await database.transaction('rw', database.dumps, database.thoughts, async () => {
    const thought = await database.thoughts.get(thoughtId);
    if (!thought) throw new Error(`No thought ${thoughtId}`);
    await database.thoughts.update(thoughtId, { outcome, tookSuggestion: false, updatedAt: now() });
    const all = await database.thoughts.where('dumpId').equals(thought.dumpId).toArray();
    if (all.every((t) => (t.id === thoughtId ? true : t.outcome !== null))) {
      await database.dumps.update(thought.dumpId, { status: 'sorted' });
    }
  });
}

/** Deletes one unload and all its thoughts. */
export async function deleteDump(dumpId: number, database: MindspaceDB = db): Promise<void> {
  await database.transaction('rw', database.dumps, database.thoughts, async () => {
    await database.thoughts.where('dumpId').equals(dumpId).delete();
    await database.dumps.delete(dumpId);
  });
}

/** Deletes every record Mindspace keeps on this device. */
export async function deleteEverything(database: MindspaceDB = db): Promise<void> {
  await database.transaction(
    'rw',
    [database.dumps, database.thoughts, database.drafts, database.settings],
    async () => {
      await Promise.all([
        database.dumps.clear(),
        database.thoughts.clear(),
        database.drafts.clear(),
        database.settings.clear(),
      ]);
    },
  );
  // The app lock record is gone with the settings, so forget the key too.
  resetLockState('disabled');
}
