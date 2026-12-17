import { findCameBack, type CameBack, type EarlierThought } from '../domain/cameBack';
import { needsSafetyCheck } from '../domain/safety';
import { openDump, openThought } from './appLock';
import { db, type MindspaceDB } from './db';

/** How many earlier entries are compared: enough to notice a loop, and quick on a slow phone. */
export const LOOK_BACK_ENTRIES = 200;

/**
 * "This came back" (PRD R18) for an entry that was just sorted: one earlier thought that closely
 * matches one of its thoughts, with the way out chosen then, or null.
 *
 * Off (null) whenever the entry's text would trigger the safety check, and earlier entries that
 * would trigger it are never quoted back. Texts are opened in memory only (they need the app lock
 * open, like History); nothing is stored.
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
  if (needsSafetyCheck(dump.text) || thoughts.some((t) => needsSafetyCheck(t.text))) return null;

  // Entries made before this one (or in the same instant, e.g. by a frozen clock), not this one.
  const earlierDumps = await database.dumps
    .where('createdAt')
    .belowOrEqual(dump.createdAt)
    .reverse()
    .filter((d) => d.id !== dumpId)
    .limit(LOOK_BACK_ENTRIES)
    .toArray();
  // Earlier entries that would trigger the safety check are never quoted back.
  const openedDumps = await Promise.all(earlierDumps.map(openDump));
  const quotable = new Map<number, number>();
  for (const d of openedDumps) {
    if (d.id !== undefined && !needsSafetyCheck(d.text)) quotable.set(d.id, d.createdAt);
  }
  const rows = await database.thoughts
    .where('dumpId')
    .anyOf([...quotable.keys()])
    .filter((t) => t.outcome !== null)
    .toArray();
  const earlier: EarlierThought[] = [];
  for (const t of await Promise.all(rows.map(openThought))) {
    const createdAt = quotable.get(t.dumpId);
    if (t.outcome === null || createdAt === undefined || needsSafetyCheck(t.text)) continue;
    earlier.push({ text: t.text, outcome: t.outcome, dumpId: t.dumpId, createdAt });
  }
  return findCameBack(
    thoughts.map((t) => ({ text: t.text, dumpId })),
    earlier,
  );
}
