import { entryWords, validateDumpText, type Dump } from '../domain/dump';
import { clearDraftFallback, clearEditDrafts, clearSeparateDraft } from './drafts';
import { forgetQuestion } from './openQuestion';
import type { Outcome } from '../domain/routing';
import { isSafetyPlan } from '../domain/safetyPlan';
import { setAppearance } from '../lib/appearance';
import { forgetLockAfterErase, getLockStatus, openDump, openThought, sealField } from './appLock';
import { db, type MindspaceDB, type Thought } from './db';
import { DumpValidationError } from './dumps';
import { soundThought } from './sound';
import { getThoughts, isThoughtDone } from './thoughts';

export interface HistoryEntry {
  dump: Dump & { id: number };
  thoughts: Thought[];
}

/** Every unload with its thoughts, newest first. */
export async function getHistory(database: MindspaceDB = db): Promise<HistoryEntry[]> {
  // Read everything first, then decrypt: keeps live-query tracking intact.
  const [sealedDumps, sealedThoughts] = await Promise.all([
    // Not by the index on its date: an entry whose date is damaged isn't in there.
    database.dumps.toArray(),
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
    }))
    .sort((a, b) => b.dump.createdAt - a.dump.createdAt || b.dump.id - a.dump.id);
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
    // Words begun in a step's box still wait for an answer, and perhaps for the safety question
    // (H-30), so the entry stays among those to be sorted. So does one with a step not yet reached.
    const settled = (t: Thought) =>
      t.id === thoughtId ? t.respondedAt !== null || t.step === null : isThoughtDone(t);
    if (all.every(settled)) {
      await database.dumps.update(thought.dumpId, { status: 'sorted' });
    }
  });
}

/** The entry changed somewhere else while this change was being prepared. Nothing was written. */
export class EntryChangedError extends Error {
  constructor() {
    super('The entry changed while saving');
    this.name = 'EntryChangedError';
  }
}

/**
 * Changes one thought's words, or removes it (`text` null). The entry's own words are rewritten
 * from its thoughts at the same time: they hold everything that was first put down, and search,
 * backups and the safety check read them, so a corrected or deleted thought must not live on there.
 */
async function rewriteThought(
  thoughtId: number,
  text: string | null,
  database: MindspaceDB,
  now: () => number,
): Promise<void> {
  const target = await database.thoughts.get(thoughtId);
  if (!target) throw new Error(`No thought ${String(thoughtId)}`);
  const { dumpId } = target;
  const before = await getThoughts(dumpId, database);
  const after = before.flatMap((t) => {
    if (t.id !== thoughtId) return [t.text];
    return text === null ? [] : [text];
  });
  // An entry never stays behind empty: its last thought takes it along.
  if (after.length === 0) return deleteDump(dumpId, database);

  // Seal before the transaction: an IndexedDB transaction can't wait on Web Crypto.
  const sealed = text === null ? null : await sealField(database, 'thoughts.text', text);
  const words = await sealField(database, 'dumps.text', entryWords(after));

  await database.transaction('rw', database.dumps, database.thoughts, async () => {
    const rows = await database.thoughts.where('dumpId').equals(dumpId).toArray();
    // The words above were put together from what was read before: another tab may have moved on.
    const same =
      rows.length === before.length &&
      before.every((b) =>
        rows.some((r) => r.id === b.id && soundThought(r).updatedAt === b.updatedAt),
      );
    if (!same) throw new EntryChangedError();
    if (sealed === null) {
      await database.thoughts.delete(thoughtId);
      // It may have been the only thought still waiting to be sorted.
      const sorted = rows.filter((r) => r.id !== thoughtId).every(isThoughtDone);
      await database.dumps.update(dumpId, { text: words, ...(sorted && { status: 'sorted' }) });
    } else {
      await database.thoughts.update(thoughtId, { text: sealed, updatedAt: now() });
      await database.dumps.update(dumpId, { text: words });
    }
  });
  // Cards left open for this entry on Separate still hold the old words.
  await clearSeparateDraft(dumpId, database);
  await clearEditDrafts(dumpId, thoughtId, database);
}

function validWords(raw: string): string {
  const result = validateDumpText(raw);
  if (!result.ok) throw new DumpValidationError(result.reason);
  return result.text;
}

/** Corrects one thought's words (PRD R24). Its answers, way out, step and plan stay. */
export async function editThought(
  thoughtId: number,
  raw: string,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  await rewriteThought(thoughtId, validWords(raw), database, now);
}

/** Deletes one thought from its entry; the last one takes the entry with it (PRD R24). */
export async function deleteThought(thoughtId: number, database: MindspaceDB = db): Promise<void> {
  await rewriteThought(thoughtId, null, database, Date.now);
}

/** Corrects an entry that hasn't been separated into thoughts yet (PRD R24). */
export async function editEntry(
  dumpId: number,
  raw: string,
  database: MindspaceDB = db,
): Promise<void> {
  const words = await sealField(database, 'dumps.text', validWords(raw));
  await database.transaction('rw', database.dumps, database.thoughts, async () => {
    if (!(await database.dumps.get(dumpId))) throw new Error(`No dump ${String(dumpId)}`);
    // Separated in another tab meanwhile: its thoughts hold the words now.
    if ((await database.thoughts.where('dumpId').equals(dumpId).count()) > 0) {
      throw new EntryChangedError();
    }
    await database.dumps.update(dumpId, { text: words });
  });
  await clearSeparateDraft(dumpId, database);
  await clearEditDrafts(dumpId, null, database);
}

/** Deletes one unload and all its thoughts. */
export async function deleteDump(dumpId: number, database: MindspaceDB = db): Promise<void> {
  await database.transaction('rw', database.dumps, database.thoughts, async () => {
    await database.thoughts.where('dumpId').equals(dumpId).delete();
    await database.dumps.delete(dumpId);
  });
  // No text may outlive its entry: drop any cards or corrections being written for it.
  await clearSeparateDraft(dumpId, database);
  await clearEditDrafts(dumpId, undefined, database);
}

export interface EraseOptions {
  /**
   * Keep the safety plan (QA-6). The lock screen's "Forgot your passcode?" erase keeps it: it is
   * stored unencrypted by design, and someone locked out in distress must not lose their crisis
   * contact. Settings → Delete everything removes it. Defaults to keeping it only while locked,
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
  forgetQuestion();
  setAppearance('dark');
  // The app lock record is gone with the settings, so forget the key here and in other tabs.
  forgetLockAfterErase();
}

/** The lock screen's erase for a forgotten passcode: everything goes except the safety plan. */
export function eraseAfterForgottenPasscode(database: MindspaceDB = db): Promise<void> {
  return deleteEverything(database, { keepSafetyPlan: true });
}
