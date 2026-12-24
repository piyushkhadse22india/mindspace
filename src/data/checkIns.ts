import { isValidPlannedTime } from '../domain/plan';
import { needsSafetyCheck } from '../domain/safety';
import { openDump, openThought } from './appLock';
import { db, type CheckIn, type MindspaceDB, type Thought } from './db';

/**
 * Plan check-in (PRD R17). When a planned thought's time has passed, Unload offers it back once:
 * Done, New time or Let it rest. No server and no notification: it waits for the person to open
 * the app. Nothing here is new private text, so nothing new is sealed.
 */
export class CheckInError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CheckInError';
  }
}

const CHECK_INS: readonly unknown[] = ['done', 'rested'];

/** Planned, its time has come, and the person hasn't come back to it yet. */
export function isDueCheckIn(
  t: Pick<Thought, 'outcome' | 'plannedFor' | 'checkIn'>,
  now: number,
): boolean {
  return t.outcome === 'plan' && t.plannedFor !== null && t.plannedFor <= now && t.checkIn == null;
}

/**
 * The one thought to offer back, oldest planned time first, or null. Never a list and never a
 * count (H-14, H-23). Opens the thought's text, so it throws while Mindspace is locked.
 *
 * A thought is passed over when it, or the entry it came from, would trigger the safety check:
 * words about suicide or self-harm are never quoted back beside "Done" and "Let it rest" (H-23).
 * The plan itself stays in History.
 */
export async function getDueCheckIn(
  now: number = Date.now(),
  database: MindspaceDB = db,
): Promise<Thought | null> {
  // Thoughts without a plan (plannedFor null) aren't in the index at all.
  // The index returns the rest oldest planned time first.
  const due = await database.thoughts
    .where('plannedFor')
    .belowOrEqual(now)
    .filter((t) => isDueCheckIn(t, now))
    .toArray();
  for (const sealed of due) {
    const thought = await openThought(sealed);
    if (needsSafetyCheck(thought.text)) continue;
    const dump = await database.dumps.get(thought.dumpId);
    if (dump && needsSafetyCheck((await openDump(dump)).text)) continue;
    return thought;
  }
  return null;
}

/**
 * Done or Let it rest. The first answer stays: a double tap, or another tab answering at the same
 * moment, can't overwrite it.
 */
export async function recordCheckIn(
  thoughtId: number,
  checkIn: CheckIn,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  // Checked at run time too: the value is stored as it is and read back by backups.
  if (!CHECK_INS.includes(checkIn)) throw new CheckInError('Unknown check-in');
  await database.transaction('rw', database.thoughts, async () => {
    const thought = await database.thoughts.get(thoughtId);
    if (!thought) throw new CheckInError(`No thought ${String(thoughtId)}`);
    if (thought.checkIn != null) return;
    const t = now();
    await database.thoughts.update(thoughtId, { checkIn, checkInAt: t, updatedAt: t });
  });
}

/** New time: moves the plan and changes nothing else, so it comes back again at the new time. */
export async function reschedulePlan(
  thoughtId: number,
  plannedFor: number,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const t = now();
  if (!isValidPlannedTime(plannedFor, t)) {
    throw new CheckInError('A new time needs to be in the future');
  }
  const updated = await database.thoughts.update(thoughtId, { plannedFor, updatedAt: t });
  if (updated === 0) throw new CheckInError(`No thought ${String(thoughtId)}`);
}
