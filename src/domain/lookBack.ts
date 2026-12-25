import { findQuiet, type SeenThought } from './cameBack';
import type { Outcome } from './routing';
import { entryNeedsSafetyCheck, needsSafetyCheck } from './safety';
import { splitIntoThoughts } from './split';

/**
 * The gentle look-back (PRD R25): what the person did in the last seven days, in words. Worked out
 * on the device each time it is opened; nothing is stored. There is no number, comparison, streak
 * or mention of what wasn't done anywhere in it, so a hard week can't read as a bad mark (H-26).
 */
export const LOOK_BACK_DAYS = 7;
/** How long before that something can have come up and still be worth calling quiet now. */
const EARLIER_DAYS = 28;
const MOST_FINISHED = 6;
const MOST_QUIET = 3;

/** What it reads of an entry. History's entries fit as they are. */
export interface LookBackEntry {
  dump: { id: number; text: string; createdAt: number; lighter?: boolean | null };
  thoughts: readonly LookBackThought[];
}

interface LookBackThought {
  text: string;
  outcome: Outcome | null;
  step: string | null;
  stepDone: boolean | null;
  breathed: boolean | null;
  grounded?: boolean | null;
  respondedAt: number | null;
  checkIn?: 'done' | 'rested' | null;
  checkInAt?: number | null;
}

export interface Finished {
  /** The person's own words: the small step itself, or the thought they planned to come back to. */
  words: string;
  kind: 'step' | 'plan';
  at: number;
}

export interface LookBack {
  /** The days on which they said they felt lighter, oldest first. Never the days they didn't. */
  lighterOn: Date[];
  /** Newest first. */
  finished: Finished[];
  /** There was more than fits here. */
  moreFinished: boolean;
  breathed: boolean;
  lookedAround: boolean;
  /** Said, never quoted: it was let go. */
  letGo: boolean;
  quiet: string[];
}

/** Midnight, local time, `days` days before the day of `now`. */
function startOfDayBefore(now: Date, days: number): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).getTime();
}

const needsCheck = (e: LookBackEntry) => entryNeedsSafetyCheck(e.dump, e.thoughts);

/** When an entry was sorted to the end, which is when "Lighter than before?" was asked. */
const sortedAt = (e: LookBackEntry) =>
  Math.max(e.dump.createdAt, ...e.thoughts.map((t) => t.respondedAt ?? 0));

export function lookBack(entries: readonly LookBackEntry[], now: Date): LookBack {
  const from = startOfDayBefore(now, LOOK_BACK_DAYS - 1);
  const until = now.getTime();
  const inWeek = (time: number | null | undefined): time is number =>
    time != null && time >= from && time <= until;
  // An entry that calls for the safety question is left out whole: nothing from it is quoted, and
  // nothing is said about it either (H-10, H-26).
  const safe = entries.filter((e) => !needsCheck(e));
  const thoughts = safe.flatMap((e) => e.thoughts);

  const finished: Finished[] = [];
  for (const t of thoughts) {
    if (t.outcome === 'act' && t.stepDone && t.step && inWeek(t.respondedAt)) {
      // A step is typed after the safety question was asked, so it is looked at here too.
      if (!needsSafetyCheck(t.step)) {
        finished.push({ words: t.step, kind: 'step', at: t.respondedAt });
      }
    } else if (t.outcome === 'plan' && t.checkIn === 'done' && inWeek(t.checkInAt)) {
      finished.push({ words: t.text, kind: 'plan', at: t.checkInAt });
    }
  }
  finished.sort((a, b) => b.at - a.at);

  const soothed = thoughts.filter((t) => t.outcome === 'soothe' && inWeek(t.respondedAt));
  return {
    lighterOn: daysOf(
      safe
        .filter((e) => e.dump.lighter === true)
        .map(sortedAt)
        .filter(inWeek),
    ),
    finished: finished.slice(0, MOST_FINISHED),
    moreFinished: finished.length > MOST_FINISHED,
    breathed: soothed.some((t) => t.breathed === true),
    lookedAround: soothed.some((t) => t.grounded === true),
    letGo: thoughts.some(
      (t) =>
        (t.outcome === 'release' && t.stepDone === true && inWeek(t.respondedAt)) ||
        (t.outcome === 'plan' && t.checkIn === 'rested' && inWeek(t.checkInAt)),
    ),
    quiet: quietThisWeek(entries, finished, from, until, now),
  };
}

/** Each day once, oldest first. */
function daysOf(times: readonly number[]): Date[] {
  const days = new Map(
    [...times].sort((a, b) => a - b).map((t) => [new Date(t).toDateString(), new Date(t)] as const),
  );
  return [...days.values()];
}

function quietThisWeek(
  entries: readonly LookBackEntry[],
  finished: readonly Finished[],
  from: number,
  until: number,
  now: Date,
): string[] {
  const recent = entries.filter((e) => e.dump.createdAt >= from && e.dump.createdAt <= until);
  // Nothing put down this week: everything would be "quiet", which says nothing. And in a week with
  // words about suicide or self-harm, old worries stay where they are.
  if (recent.length === 0 || recent.some(needsCheck)) return [];
  const thisWeek = [
    // An entry saved without separating is still several thoughts.
    ...recent.flatMap((e) =>
      e.thoughts.length > 0 ? e.thoughts.map((t) => t.text) : splitIntoThoughts(e.dump.text),
    ),
    // Came back to this week, so not quiet.
    ...finished.map((f) => f.words),
  ];
  const earliest = startOfDayBefore(now, LOOK_BACK_DAYS - 1 + EARLIER_DAYS);
  const earlier: SeenThought[] = entries
    .filter((e) => e.dump.createdAt >= earliest && e.dump.createdAt < from && !needsCheck(e))
    .flatMap(({ dump, thoughts }) =>
      thoughts.map((t) => ({
        text: t.text,
        dumpId: dump.id,
        createdAt: dump.createdAt,
        letGo: t.outcome === 'release' || t.checkIn === 'rested',
      })),
    );
  return findQuiet(thisWeek, earlier, MOST_QUIET);
}

/** Whether there is nothing to say about the week, which is fine too. */
export function isQuietWeek(l: LookBack): boolean {
  return (
    l.lighterOn.length === 0 &&
    l.finished.length === 0 &&
    !l.breathed &&
    !l.lookedAround &&
    !l.letGo &&
    l.quiet.length === 0
  );
}

/** "You felt lighter after sorting on Monday, Wednesday and Friday." Seven days: no name repeats. */
export function describeLighter(days: readonly Date[], locale?: string): string {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' });
  const names = days.map((d) => weekday.format(d));
  const last = names.at(-1) ?? '';
  const before = names.slice(0, -1).join(', ');
  return `You felt lighter after sorting on ${before ? `${before} and ${last}` : last}.`;
}
