import { normaliseDumpText } from '../domain/dump';
import { isFeeling, MAX_STEP_LENGTH, type Feeling } from '../domain/feelings';
import { isValidPlannedTime } from '../domain/plan';
import { stepBelongsTo } from '../domain/step';
import { sealField } from './appLock';
import { db, type MindspaceDB, type Thought } from './db';

export type Response =
  | { kind: 'act'; step: string; stepDone: boolean }
  /** `forWorryTime`: left for worry time, rather than for an hour the person picked. */
  | {
      kind: 'plan';
      plannedFor: number;
      forWorryTime?: boolean;
      /** What to do first when the time comes (PRD R30). '' for none; absent keeps what is there. */
      step?: string;
    }
  | {
      kind: 'soothe';
      feeling: Feeling | null;
      /** Breathing: true for the full minute, false when stopped; null when grounding instead. */
      breathed: boolean | null;
      /** 5-4-3-2-1 grounding: true when finished, false when stopped; null when breathing instead. */
      grounded: boolean | null;
    }
  | { kind: 'release' };

export class ResponseValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResponseValidationError';
  }
}

/** A person's own words for a step, tidied; throws when there are none or too many. */
function toStep(words: string): string {
  const step = normaliseDumpText(words);
  if (!step || step.length > MAX_STEP_LENGTH) {
    throw new ResponseValidationError(`A step needs 1–${MAX_STEP_LENGTH} characters`);
  }
  return step;
}

function toPatch(response: Response, now: number): Partial<Thought> {
  switch (response.kind) {
    case 'act':
      return { step: toStep(response.step), stepDone: response.stepDone, stepFor: 'act' };
    case 'plan':
      if (!isValidPlannedTime(response.plannedFor, now)) {
        throw new ResponseValidationError('A plan needs a time in the future');
      }
      // A new plan is a new check-in, whatever was answered about an earlier one (PRD R17).
      return {
        plannedFor: response.plannedFor,
        ...(response.step === undefined
          ? {}
          : response.step.trim()
            ? { step: toStep(response.step), stepDone: null, stepFor: 'plan' }
            : { step: null, stepDone: null, stepFor: null }),
        checkIn: null,
        checkInAt: null,
        offeredDays: null,
        offeredAt: null,
        forWorryTime: response.forWorryTime ? true : null,
      };
    case 'soothe':
      if (response.feeling !== null && !isFeeling(response.feeling)) {
        throw new ResponseValidationError('Unknown feeling');
      }
      if (response.breathed !== null && response.grounded !== null) {
        throw new ResponseValidationError('Soothe is either breathing or grounding, not both');
      }
      return {
        feeling: response.feeling,
        breathed: response.breathed,
        grounded: response.grounded,
      };
    case 'release':
      // Told apart from a skipped step, so the close never says "let go" for one (A11Y3-1).
      return { stepDone: true, stepFor: 'release' };
  }
}

/** Saves what the person did with a thought's way out. "Not now" saves nothing. */
export async function saveResponse(
  thoughtId: number,
  response: Response,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const t = now();
  const patch = toPatch(response, t);
  if (typeof patch.step === 'string') {
    patch.step = await sealField(database, 'thoughts.step', patch.step);
  }
  const updated = await database.thoughts.update(thoughtId, (thought) => {
    // Words written for another way out, before the thought was moved here, don't become its own.
    if (response.kind === 'release' && stepBelongsTo(thought) !== 'release') thought.step = null;
    Object.assign(thought, patch, { respondedAt: t, updatedAt: t });
  });
  if (updated === 0) throw new ResponseValidationError(`No thought ${thoughtId}`);
}

/**
 * Keeps what is being typed in the box of Act or Plan, before its button is pressed, so a reload or
 * Back loses nothing and the safety phrase check can see it (H-30). Not an answer: the thought isn't
 * done. Does nothing once it is, or once it has another way out: that is the newer word. Words that
 * don't fit aren't cut: the box says so, and what was kept before them stays.
 */
export async function keepStepWords(
  thoughtId: number,
  words: string,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const typed = normaliseDumpText(words);
  if (typed.length > MAX_STEP_LENGTH) return;
  const step = typed ? await sealField(database, 'thoughts.step', typed) : null;
  const t = now();
  await database.thoughts.update(thoughtId, (thought) => {
    const { outcome, respondedAt } = thought;
    if ((outcome !== 'act' && outcome !== 'plan') || respondedAt !== null) return;
    Object.assign(thought, { step, stepDone: null, stepFor: step && outcome, updatedAt: t });
  });
}

/**
 * Keeps what the person would tell a friend about a thought (PRD R31), or takes it away again (no
 * words). The thought isn't done: whether to let it go is still theirs to say. Only for a thought
 * that is still being released: another tab may have moved it, and its small step stays as it is.
 */
export async function saveKindWords(
  thoughtId: number,
  words: string,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const step = words.trim() ? await sealField(database, 'thoughts.step', toStep(words)) : null;
  const t = now();
  const result = { kept: false };
  await database.thoughts.update(thoughtId, (thought) => {
    if (thought.outcome !== 'release') return;
    if (stepBelongsTo(thought) !== 'release') thought.stepDone = null;
    Object.assign(thought, { step, stepFor: 'release', updatedAt: t });
    result.kept = true;
  });
  if (!result.kept) throw new ResponseValidationError(`No thought ${thoughtId} to release`);
}
