import type { Dump } from '../domain/dump';
import { clearDraftFallback, clearSeparateDraft } from './drafts';
import type { Outcome } from '../domain/routing';
import { isSafetyPlan } from '../domain/safetyPlan';
import { forgetLockAfterErase, getLockStatus, openDump, openThought } from './appLock';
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

/**
 * The Later list: planned thoughts from the start of today onwards, soonest first. A plan the
 * person already came back to (Done or Let it rest, PRD R17) isn't coming up any more.
 */
export async function getComingUp(now: Date, database: MindspaceDB = db): Promise<Thought[]> {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const planned = await database.thoughts
    .where('plannedFor')
    .aboveOrEqual(startOfToday)
    .filter((t) => t.outcome === 'plan' && t.checkIn == null)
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
    // Moved back to Plan: the plan is open again, even if it was answered before (UX2-7).
    const reopened =
      outcome === 'plan' && thought.outcome !== 'plan' ? { checkIn: null, checkInAt: null } : {};
    await database.thoughts.update(thoughtId, {
      outcome,
      ...reopened,
      tookSuggestion: false,
      updatedAt: now(),
    });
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
  // No text may outlive its entry: drop any cards being edited for it on Separate.
  await clearSeparateDraft(dumpId, database);
}

export interface EraseOptions {
  /**
   * Keep the safety plan (QA-6). The lock screen's "Forgot your passcode?" erase keeps it: it is
   * stored unencrypted by design, and someone locked out in distress must not lose their crisis
   * contact. Your data → Delete everything removes it. Defaults to keeping it only while locked,
   * which is exactly when the forgot-passcode erase is offered.
   */
  keepSafetyPlan?: boolean;
}

/** Deletes every record Mindspace keeps on this device (the safety plan only when asked to). */
export async function deleteEverything(
  database: MindspaceDB = db,
  options: EraseOptions = {},
): Promise<void> {
  const keepSafetyPlan = options.keepSafetyPlan ?? getLockStatus() === 'locked';
  await database.transaction(
    'rw',
    [database.dumps, database.thoughts, database.drafts, database.settings],
    async () => {
      const plan = keepSafetyPlan ? await database.settings.get('safetyPlan') : undefined;
      await Promise.all([
        database.dumps.clear(),
        database.thoughts.clear(),
        database.drafts.clear(),
        database.settings.clear(),
      ]);
      if (plan && isSafetyPlan(plan.value)) await database.settings.put(plan);
    },
  );
  // The copy written as a page closes lives outside the database (SEC2-9).
  clearDraftFallback();
  // The app lock record is gone with the settings, so forget the key here and in other tabs.
  forgetLockAfterErase();
}

/** The lock screen's erase for a forgotten passcode: everything goes except the safety plan. */
export function eraseAfterForgottenPasscode(database: MindspaceDB = db): Promise<void> {
  return deleteEverything(database, { keepSafetyPlan: true });
}
