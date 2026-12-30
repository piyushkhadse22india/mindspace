import { normaliseDumpText, MAX_DUMP_LENGTH } from '../domain/dump';
import { entryNeedsSafetyCheck } from '../domain/safety';
import type { Influence, Intensity, Outcome, Timing } from '../domain/routing';
import { MAX_THOUGHTS } from '../domain/split';
import { onlyBegun, ownStep, stepBelongsTo } from '../domain/step';
import { openDump, openThought, sealField } from './appLock';
import { db, type MindspaceDB, type Thought } from './db';
import { moveEditDrafts } from './drafts';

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

/** The answers and response a thought carries; kept when its text doesn't change. */
const PROGRESS_FIELDS = [
  'influence',
  'timing',
  'intensity',
  'outcome',
  'tookSuggestion',
  'step',
  'stepDone',
  'plannedFor',
  'feeling',
  'breathed',
  'grounded',
  'respondedAt',
  'checkIn',
  'checkInAt',
  'forWorryTime',
  'stepFor',
] as const satisfies readonly (keyof Thought)[];

type Progress = Pick<Thought, (typeof PROGRESS_FIELDS)[number]>;

const NO_PROGRESS: Progress = {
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
  grounded: null,
  respondedAt: null,
  checkIn: null,
  checkInAt: null,
  forWorryTime: null,
  stepFor: null,
};

function progressOf(t: Thought): Progress {
  const out = { ...NO_PROGRESS } as Record<keyof Progress, unknown>;
  for (const f of PROGRESS_FIELDS) out[f] = t[f] ?? null;
  return out as Progress;
}

/**
 * Replaces a dump's thoughts with the given texts, in order, in one transaction. A thought whose
 * text is unchanged keeps its answers, way out and step, so going back to Separate and pressing
 * "Looks right" again never loses a plan.
 */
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

  const previous = await getThoughts(dumpId, database);
  const unused = [...previous];
  const matches = clean.map((text) => {
    const i = unused.findIndex((t) => t.text === text);
    return i === -1 ? undefined : unused.splice(i, 1)[0];
  });
  const carried = matches.map((match) => (match ? progressOf(match) : { ...NO_PROGRESS }));
  // Seal before the transaction: an IndexedDB transaction can't wait on Web Crypto.
  const sealed = await Promise.all(clean.map((t) => sealField(database, 'thoughts.text', t)));
  const sealedSteps = await Promise.all(
    carried.map((p) =>
      p.step === null ? Promise.resolve(null) : sealField(database, 'thoughts.step', p.step),
    ),
  );

  const ids = await database.transaction('rw', database.dumps, database.thoughts, async () => {
    if (!(await database.dumps.get(dumpId))) {
      throw new ThoughtsValidationError(`No dump ${dumpId}`);
    }
    await database.thoughts.where('dumpId').equals(dumpId).delete();
    const t = now();
    const added = await database.thoughts.bulkAdd(
      sealed.map((text, position) => ({
        ...(carried[position] ?? NO_PROGRESS),
        step: sealedSteps[position] ?? null,
        dumpId,
        position,
        text,
        createdAt: t,
        updatedAt: t,
      })),
      { allKeys: true },
    );
    await database.dumps.update(dumpId, { status: 'unsorted' });
    return added;
  });
  // A correction being written in History follows its thought to the new id. For words that were
  // changed or separated here, it goes: this is the newer version, and it could never be shown.
  const moved = new Map<number, number>();
  matches.forEach((match, i) => {
    const to = ids[i];
    if (match?.id !== undefined && to !== undefined) moved.set(match.id, to);
  });
  await moveEditDrafts(dumpId, moved, database).catch(() => undefined);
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
 * Records the chosen way out. Choosing again (after "Change") clears the earlier step, so a plan
 * from another way out never lingers. The dump is not sorted yet: that waits for the step.
 */
export async function chooseOutcome(
  thoughtId: number,
  outcome: Outcome,
  tookSuggestion: boolean,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const updated = await database.thoughts.update(thoughtId, {
    outcome,
    tookSuggestion,
    step: null,
    stepDone: null,
    plannedFor: null,
    feeling: null,
    breathed: null,
    grounded: null,
    respondedAt: null,
    checkIn: null,
    checkInAt: null,
    forWorryTime: null,
    stepFor: null,
    updatedAt: now(),
  });
  if (updated === 0) throw new ThoughtsValidationError(`No thought ${thoughtId}`);
}

/**
 * A thought is done once it has a way out and its step was completed or explicitly skipped
 * (`respondedAt` is set either way). Until then, resuming lands on its card or its step (QA-1).
 */
export function isThoughtDone(t: Pick<Thought, 'outcome' | 'respondedAt'>): boolean {
  return t.outcome !== null && t.respondedAt !== null;
}

/**
 * "Skip this step": the way out stays; the step is marked as passed so it isn't asked again. Words
 * begun in the box of Act or Plan go: skipping is leaving them unsaid. `keepWords` is for words that
 * bring the safety question, which tells the person that their words are saved.
 */
export async function skipStep(
  thoughtId: number,
  { keepWords = false }: { keepWords?: boolean } = {},
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const t = now();
  const updated = await database.thoughts.update(thoughtId, (thought) => {
    // Also those begun before the way out was changed in History.
    const begun = thought.respondedAt === null && stepBelongsTo(thought) !== 'release';
    if (begun && !keepWords) {
      Object.assign(thought, { step: null, stepDone: null, stepFor: null });
    }
    Object.assign(thought, { respondedAt: t, updatedAt: t });
  });
  if (updated === 0) throw new ThoughtsValidationError(`No thought ${thoughtId}`);
}

/**
 * Marks the dump sorted once every thought is done, and only then (so "Lighter than before?"
 * is still asked if the person leaves during the last step). Returns whether it is sorted.
 */
export async function settleDump(dumpId: number, database: MindspaceDB = db): Promise<boolean> {
  return database.transaction('rw', database.dumps, database.thoughts, async () => {
    const all = await database.thoughts.where('dumpId').equals(dumpId).toArray();
    const done = all.length > 0 && all.every(isThoughtDone);
    if (done) await database.dumps.update(dumpId, { status: 'sorted' });
    return done;
  });
}

export type OutcomeSummary = Record<Outcome, number>;

/** Whether something was done about a thought: its step was finished, not skipped. */
function wasActedOn(t: Thought): boolean {
  switch (t.outcome) {
    case 'act':
      return ownStep(t).words !== null && !onlyBegun(t);
    case 'plan':
      return t.plannedFor !== null;
    case 'soothe':
      return t.feeling !== null || t.breathed !== null || t.grounded != null;
    case 'release':
      return ownStep(t).done;
    case null:
      return false;
  }
}

/**
 * What the close says was done. A skipped step is left out: a plan with no time never comes back,
 * so "1 planned" would be untrue (A11Y3-1).
 */
export function summarise(thoughts: readonly Thought[]): OutcomeSummary {
  const summary: OutcomeSummary = { act: 0, plan: 0, soothe: 0, release: 0 };
  for (const t of thoughts) if (t.outcome && wasActedOn(t)) summary[t.outcome] += 1;
  return summary;
}

export interface UnsortedDump {
  dumpId: number;
  /** Whether it was already separated into thoughts. */
  separated: boolean;
  /** Whether its words, or a thought edited since, call for the safety question first (H-10). */
  needsSafetyCheck: boolean;
}

/**
 * The most recent dump still waiting to be sorted, if any. Opens its text for the safety check,
 * so it throws while Mindspace is locked (Unload isn't shown then).
 */
export async function findUnsortedDump(database: MindspaceDB = db): Promise<UnsortedDump | null> {
  const dump = await database.dumps
    .orderBy('createdAt')
    .reverse()
    .filter((d) => d.status === 'unsorted')
    .first();
  if (dump?.id === undefined) return null;
  const thoughts = await getThoughts(dump.id, database);
  return {
    dumpId: dump.id,
    separated: thoughts.length > 0,
    needsSafetyCheck: entryNeedsSafetyCheck(await openDump(dump), thoughts),
  };
}
