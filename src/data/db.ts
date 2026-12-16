import Dexie, { type EntityTable } from 'dexie';
import type { Dump } from '../domain/dump';
import type { Influence, Intensity, Outcome, Timing } from '../domain/routing';

export interface Draft {
  id: 'current';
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
  createdAt: number;
  updatedAt: number;
}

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
    this.version(1).stores({
      dumps: '++id, createdAt, status',
      drafts: 'id',
      settings: 'key',
    });
    // v2 (M2): thought cards. Existing dumps stay 'unsorted' and can be separated later.
    this.version(2).stores({
      thoughts: '++id, dumpId, [dumpId+position]',
    });
  }
}

export const db = new MindspaceDB();
