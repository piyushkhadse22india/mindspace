import { isValidPlannedTime } from '../domain/plan';
import { entryNeedsSafetyCheck } from '../domain/safety';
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

/** An unanswered card is offered on at most this many days; after that it waits in History. */
export const MAX_OFFERED_DAYS = 3;
/** An unanswered card isn't shown again, and no other card takes its place, for this long. */
export const OFFER_AGAIN_AFTER_MS = 3 * 3_600_000;

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** Whether an unanswered card has been shown on enough days to leave it be. */
function offeredEnough(t: Pick<Thought, 'offeredDays' | 'offeredAt'>, now: number): boolean {
  return (
    (t.offeredDays ?? 0) >= MAX_OFFERED_DAYS && !(t.offeredAt != null && sameDay(t.offeredAt, now))
  );
}

/**
 * The one thought to offer back, or null: the plan whose time came most recently, so a timely one
 * is never hidden behind an older one. Never a list and never a count (H-14, H-23). Opens the
 * thought's text, so it throws while Mindspace is locked.
 *
 * A card left unanswered isn't repeated on every visit: not again for a few hours, and on at most
 * three days in all. Then it waits in History without another word.
 *
 * In worry time (PRD R26) the few hours' pause doesn't count: the person set this time aside to go
 * through what waits, so the next one is there as soon as they ask for it. The three days still do.
 *
 * A thought is passed over when it, its entry or anything else in that entry would trigger the
 * safety check: words about suicide or self-harm are never quoted back beside "Let it rest"
 * (H-23). The plan itself stays in History.
 */
export async function getDueCheckIn(
  now: number = Date.now(),
  database: MindspaceDB = db,
  options: { worryTime?: boolean } = {},
): Promise<Thought | null> {
  return (await lookForDue(now, database, options)).thought;
}

export interface DueLookup {
  thought: Thought | null;
  /**
   * There is a due plan that isn't offered (shown often enough, or never quoted back). Then the app
   * must not say that nothing is waiting: that wouldn't be true.
   */
  heldBack: boolean;
}

/** The same look-up, with whether anything was passed over on the way. */
export async function lookForDue(
  now: number = Date.now(),
  database: MindspaceDB = db,
  { worryTime = false }: { worryTime?: boolean } = {},
): Promise<DueLookup> {
  // Thoughts without a plan (plannedFor null) aren't in the index at all.
  const due = await database.thoughts
    .where('plannedFor')
    .belowOrEqual(now)
    .reverse()
    .filter((t) => isDueCheckIn(t, now))
    .toArray();
  const justOffered = (t: Thought) =>
    t.offeredAt != null && t.offeredAt <= now && now - t.offeredAt < OFFER_AGAIN_AFTER_MS;
  if (!worryTime && due.some(justOffered)) return { thought: null, heldBack: true };
  let heldBack = false;
  for (const sealed of due) {
    if (offeredEnough(sealed, now)) {
      heldBack = true;
      continue;
    }
    const dump = await database.dumps.get(sealed.dumpId);
    const siblings = await database.thoughts.where('dumpId').equals(sealed.dumpId).toArray();
    const entry = dump ? await openDump(dump) : { text: '' };
    if (entryNeedsSafetyCheck(entry, await Promise.all(siblings.map(openThought)))) {
      heldBack = true;
      continue;
    }
    return { thought: await openThought(sealed), heldBack };
  }
  return { thought: null, heldBack };
}

/** Notes that the card was shown, so an unanswered one doesn't come back on every visit. */
export async function markOffered(
  thoughtId: number,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const t = now();
  await database.thoughts
    .where('id')
    .equals(thoughtId)
    .modify((row) => {
      if (row.offeredAt == null || !sameDay(row.offeredAt, t)) {
        row.offeredDays = (row.offeredDays ?? 0) + 1;
      }
      row.offeredAt = t;
    });
}

/** Undo for Done and Let it rest: the plan is open again, as if it hadn't been answered. */
export async function undoCheckIn(thoughtId: number, database: MindspaceDB = db): Promise<void> {
  const updated = await database.thoughts.update(thoughtId, { checkIn: null, checkInAt: null });
  if (updated === 0) throw new CheckInError(`No thought ${String(thoughtId)}`);
}

/**
 * Done or Let it rest. The first answer stays: a double tap, or another tab answering at the same
 * moment, can't overwrite it. Returns the answer that stands.
 */
export async function recordCheckIn(
  thoughtId: number,
  checkIn: CheckIn,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<CheckIn> {
  // Checked at run time too: the value is stored as it is and read back by backups.
  if (!CHECK_INS.includes(checkIn)) throw new CheckInError('Unknown check-in');
  return database.transaction('rw', database.thoughts, async () => {
    const thought = await database.thoughts.get(thoughtId);
    if (!thought) throw new CheckInError(`No thought ${String(thoughtId)}`);
    if (thought.checkIn != null) return thought.checkIn;
    const t = now();
    await database.thoughts.update(thoughtId, { checkIn, checkInAt: t, updatedAt: t });
    return checkIn;
  });
}

/**
 * New time: moves the plan and changes nothing else, so it comes back again at the new time.
 * Returns the answer already given (in another tab), or null when the plan moved.
 */
export async function reschedulePlan(
  thoughtId: number,
  plannedFor: number,
  database: MindspaceDB = db,
  now: () => number = Date.now,
  { forWorryTime = false }: { forWorryTime?: boolean } = {},
): Promise<CheckIn | null> {
  const t = now();
  if (!isValidPlannedTime(plannedFor, t)) {
    throw new CheckInError('A new time needs to be in the future');
  }
  return database.transaction('rw', database.thoughts, async () => {
    const thought = await database.thoughts.get(thoughtId);
    if (!thought) throw new CheckInError(`No thought ${String(thoughtId)}`);
    if (thought.checkIn != null) return thought.checkIn;
    await database.thoughts.update(thoughtId, {
      plannedFor,
      offeredDays: null,
      offeredAt: null,
      forWorryTime: forWorryTime ? true : null,
      updatedAt: t,
    });
    return null;
  });
}
