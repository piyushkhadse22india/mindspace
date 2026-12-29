import Dexie, { type EntityTable } from 'dexie';
import type { Dump } from '../domain/dump';
import type { Feeling } from '../domain/feelings';
import type { Influence, Intensity, Outcome, Timing } from '../domain/routing';
import { lockGuard } from './lockGuard';

export interface Draft {
  /**
   * 'current': the Unload box. 'separate': the working thought cards. 'edits': corrections being
   * written in History (src/data/drafts.ts).
   */
  id: 'current' | 'separate' | 'edits';
  text: string;
  usedVoice: boolean;
  updatedAt: number;
}

/** One thought from a dump. Answers are null until given; outcome is null until chosen. */
export interface Thought {
  id?: number;
  dumpId: number;
  position: number;
  text: string;
  influence: Influence | null;
  timing: Timing | null;
  intensity: Intensity | null;
  outcome: Outcome | null;
  /** Whether the person took the suggestion or picked another way out. */
  tookSuggestion: boolean | null;
  /** M3 responses; null until given. */
  step: string | null;
  stepDone: boolean | null;
  plannedFor: number | null;
  feeling: Feeling | null;
  breathed: boolean | null;
  /**
   * Soothe's 5-4-3-2-1 grounding (F3): true when finished, false when stopped, null when not
   * chosen. Optional and unindexed, so no schema version: thoughts saved before it read as absent.
   */
  grounded?: boolean | null;
  respondedAt: number | null;
  /**
   * Plan check-in (PRD R17): what the person did when they came back to a planned thought.
   * Absent or null until then. Optional, not indexed and not a schema change: thoughts saved
   * before this field existed, and backups made before it, simply don't have it.
   */
  checkIn?: CheckIn | null;
  checkInAt?: number | null;
  /**
   * On how many days the plan check-in was shown without an answer, and when last. After a few
   * days it stops being offered (H-23); the plan stays in History. Optional, like the two above.
   */
  offeredDays?: number | null;
  offeredAt?: number | null;
  /**
   * The plan was left for worry time (PRD R26), so it moves when that time is changed. A plan the
   * person set for the same hour themselves never does. Optional, like the ones above.
   */
  forWorryTime?: boolean | null;
  /**
   * Which way out `step` and `stepDone` were given for, so they keep their meaning when the thought
   * is moved to another in History (ADR 0017). Read it with `ownStep`. Optional, like the ones above.
   */
  stepFor?: Outcome | null;
  createdAt: number;
  updatedAt: number;
}

/** Done: dealt with. Rested: let it rest. A new time keeps it open (only plannedFor changes). */
export type CheckIn = 'done' | 'rested';

export interface Setting {
  key: string;
  value: unknown;
}

/**
 * All data lives in this browser's IndexedDB. Nothing is sent to a server.
 *
 * Schema changes: never edit an existing version. Add db.version(n + 1) with an
 * upgrade() that migrates old records, and a test that opens a v(n) database.
 */
export class MindspaceDB extends Dexie {
  dumps!: EntityTable<Dump, 'id'>;
  drafts!: EntityTable<Draft, 'id'>;
  settings!: EntityTable<Setting, 'key'>;
  thoughts!: EntityTable<Thought, 'id'>;

  constructor(name = 'mindspace') {
    super(name);
    // App lock write guard (ADR 0009): no plain text while locked, no sealed text while unlocked.
    this.use(lockGuard);
    this.version(1).stores({
      dumps: '++id, createdAt, status',
      drafts: 'id',
      settings: 'key',
    });
    // v2 (M2): thought cards. Existing dumps stay 'unsorted' and can be separated later.
    this.version(2).stores({
      thoughts: '++id, dumpId, [dumpId+position]',
    });
    // v3 (M3): responses on each thought; plannedFor indexed for the Later list (M4).
    this.version(3)
      .stores({ thoughts: '++id, dumpId, [dumpId+position], plannedFor' })
      .upgrade((tx) =>
        tx
          .table<Partial<Thought>>('thoughts')
          .toCollection()
          .modify((t) => {
            t.step ??= null;
            t.stepDone ??= null;
            t.plannedFor ??= null;
            t.feeling ??= null;
            t.breathed ??= null;
            t.respondedAt ??= null;
          }),
      );
  }
}

export const db = new MindspaceDB();
