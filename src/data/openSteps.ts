import { entryNeedsSafetyCheck } from '../domain/safety';
import { ownStep } from '../domain/step';
import { openDump, openThought } from './appLock';
import { db, type MindspaceDB } from './db';

export interface OpenStep {
  thoughtId: number;
  words: string;
}

/** The ending stays an ending: this many at most, with no word about any others. */
export const MOST_OPEN_STEPS = 3;

/**
 * The small steps from one entry that were written down but not done yet, for Saved (PRD R30).
 * None from an entry that calls for the safety question: nothing in it is quoted back (H-10).
 */
export async function getOpenSteps(
  dumpId: number,
  database: MindspaceDB = db,
): Promise<OpenStep[]> {
  const sealed = await database.dumps.get(dumpId);
  if (!sealed) return [];
  const rows = await database.thoughts.where('dumpId').equals(dumpId).sortBy('position');
  const [dump, thoughts] = await Promise.all([
    openDump(sealed),
    Promise.all(rows.map(openThought)),
  ]);
  if (entryNeedsSafetyCheck(dump, thoughts)) return [];
  return thoughts
    .flatMap((t) => {
      const { words, done } = ownStep(t);
      return t.id !== undefined && t.outcome === 'act' && words && !done
        ? [{ thoughtId: t.id, words }]
        : [];
    })
    .slice(0, MOST_OPEN_STEPS);
}

/** Ticks a small step, or takes the tick back. Only ever changes a step that is there. */
export async function markStepDone(
  thoughtId: number,
  done: boolean,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const changed = await database.thoughts
    .where('id')
    .equals(thoughtId)
    .filter((t) => t.outcome === 'act' && ownStep(t).words !== null)
    .modify({ stepDone: done, updatedAt: now() });
  if (changed === 0) throw new Error(`No step to change for thought ${String(thoughtId)}`);
}
