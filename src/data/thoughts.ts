import { normaliseDumpText, MAX_DUMP_LENGTH } from '../domain/dump';
import type { Influence, Intensity, Outcome, Timing } from '../domain/routing';
import { MAX_THOUGHTS } from '../domain/split';
import { openDump, openThought, sealField } from './appLock';
import { db, type MindspaceDB, type Thought } from './db';

export class ThoughtsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ThoughtsValidationError';
  }
}

export async function getDump(dumpId: number, database: MindspaceDB = db) {
  const dump = await database.dumps.get(dumpId);
  return dump ? openDump(dump) : undefined;
}

export async function getThoughts(dumpId: number, database: MindspaceDB = db): Promise<Thought[]> {
  const thoughts = await database.thoughts
    .where('[dumpId+position]')
    .between([dumpId, -Infinity], [dumpId, Infinity])
    .toArray();
  return Promise.all(thoughts.map(openThought));
}

/** Replaces a dump's thoughts with the given texts, in order, in one transaction. */
export async function saveThoughts(
  dumpId: number,
  texts: readonly string[],
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const clean = texts.map(normaliseDumpText);
  if (clean.length === 0 || clean.length > MAX_THOUGHTS) {
    throw new ThoughtsValidationError(`Expected 1–${MAX_THOUGHTS} thoughts, got ${clean.length}`);
  }
  if (clean.some((t) => t.length === 0 || t.length > MAX_DUMP_LENGTH)) {
    throw new ThoughtsValidationError('Every thought needs text within the length limit');
  }

  const sealed = await Promise.all(clean.map((t) => sealField(database, 'thoughts.text', t)));

  await database.transaction('rw', database.dumps, database.thoughts, async () => {
    if (!(await database.dumps.get(dumpId))) {
      throw new ThoughtsValidationError(`No dump ${dumpId}`);
    }
    await database.thoughts.where('dumpId').equals(dumpId).delete();
    const t = now();
    await database.thoughts.bulkAdd(
      sealed.map((text, position) => ({
        dumpId,
        position,
        text,
        influence: null,
        timing: null,
        intensity: null,
        outcome: null,
        tookSuggestion: null,
        step: null,
        stepDone: null,
        plannedFor: null,
        feeling: null,
        breathed: null,
        respondedAt: null,
        createdAt: t,
        updatedAt: t,
      })),
    );
    await database.dumps.update(dumpId, { status: 'unsorted' });
  });
}

export interface AnswerPatch {
  influence?: Influence | null;
  timing?: Timing | null;
  intensity?: Intensity | null;
}

/** Saves answers as soon as they are given, so leaving mid-sort loses nothing. */
export async function saveAnswers(
  thoughtId: number,
  patch: AnswerPatch,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  await database.thoughts.update(thoughtId, { ...patch, updatedAt: now() });
}

/**
 * Records the chosen way out. When every thought of the dump has one, the dump is sorted.
 * Returns whether the dump is now fully sorted.
 */
export async function chooseOutcome(
  thoughtId: number,
  outcome: Outcome,
  tookSuggestion: boolean,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<boolean> {
  return database.transaction('rw', database.dumps, database.thoughts, async () => {
    const thought = await database.thoughts.get(thoughtId);
    if (!thought) throw new ThoughtsValidationError(`No thought ${thoughtId}`);
    await database.thoughts.update(thoughtId, { outcome, tookSuggestion, updatedAt: now() });
    const all = await database.thoughts.where('dumpId').equals(thought.dumpId).toArray();
    const done = all.every((t) => t.outcome !== null);
    if (done) await database.dumps.update(thought.dumpId, { status: 'sorted' });
    return done;
  });
}

export type OutcomeSummary = Record<Outcome, number>;

export function summarise(thoughts: readonly Thought[]): OutcomeSummary {
  const summary: OutcomeSummary = { act: 0, plan: 0, soothe: 0, release: 0 };
  for (const t of thoughts) if (t.outcome) summary[t.outcome] += 1;
  return summary;
}

/** The most recent dump still waiting to be sorted, if any, and whether it was already separated. */
export async function findUnsortedDump(
  database: MindspaceDB = db,
): Promise<{ dumpId: number; separated: boolean } | null> {
  const dump = await database.dumps
    .orderBy('createdAt')
    .reverse()
    .filter((d) => d.status === 'unsorted')
    .first();
  if (dump?.id === undefined) return null;
  const separated = (await database.thoughts.where('dumpId').equals(dump.id).count()) > 0;
  return { dumpId: dump.id, separated };
}
