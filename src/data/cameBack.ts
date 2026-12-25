import { findCameBack, type CameBack, type EarlierThought } from '../domain/cameBack';
import { entryNeedsSafetyCheck } from '../domain/safety';
import { openDump, openThought } from './appLock';
import { db, type MindspaceDB, type Thought } from './db';

/** How many earlier entries are compared: enough to notice a loop, and quick on a slow phone. */
export const LOOK_BACK_ENTRIES = 200;

/**
 * "This came back" (PRD R18) for an entry that was just sorted: the way out that helped last time
 * for a closely matching thought, or null.
 *
 * Off (null) whenever the entry would trigger the safety check, and earlier entries that would
 * trigger it are left out. Texts are opened in memory only (they need the app lock open, like
 * History); nothing is stored and no earlier words are shown.
 */
export async function getCameBack(
  dumpId: number,
  database: MindspaceDB = db,
): Promise<CameBack | null> {
  const sealedDump = await database.dumps.get(dumpId);
  if (!sealedDump) return null;
  const dump = await openDump(sealedDump);
  const sealedThoughts = await database.thoughts.where('dumpId').equals(dumpId).toArray();
  const thoughts = await Promise.all(sealedThoughts.map(openThought));
  if (entryNeedsSafetyCheck(dump, thoughts)) return null;

  // Entries made before this one (or in the same instant, e.g. by a frozen clock), not this one.
  const earlierDumps = await database.dumps
    .where('createdAt')
    .belowOrEqual(dump.createdAt)
    .reverse()
    .filter((d) => d.id !== dumpId)
    .limit(LOOK_BACK_ENTRIES)
    .toArray();
  const rows = await database.thoughts
    .where('dumpId')
    .anyOf(earlierDumps.flatMap((d) => (d.id === undefined ? [] : [d.id])))
    .toArray();
  const byDump = new Map<number, Thought[]>();
  for (const t of await Promise.all(rows.map(openThought))) {
    byDump.set(t.dumpId, [...(byDump.get(t.dumpId) ?? []), t]);
  }
  const earlier: EarlierThought[] = [];
  for (const d of await Promise.all(earlierDumps.map(openDump))) {
    if (d.id === undefined) continue;
    const entry = byDump.get(d.id) ?? [];
    // An entry that would trigger the safety check, in any of its thoughts, is left out whole.
    if (entryNeedsSafetyCheck(d, entry)) continue;
    for (const t of entry) {
      if (t.outcome === null) continue;
      const { id: dumpId, createdAt } = d;
      earlier.push({
        text: t.text,
        outcome: t.outcome,
        dumpId,
        createdAt,
        lighter: d.lighter === true,
      });
    }
  }
  return findCameBack(
    thoughts.map((t) => ({ text: t.text, dumpId })),
    earlier,
  );
}
