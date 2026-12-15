import Dexie, { type EntityTable } from 'dexie';
import type { Dump } from '../domain/dump';

export interface Draft {
  id: 'current';
  text: string;
  usedVoice: boolean;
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

  constructor(name = 'mindspace') {
    super(name);
    this.version(1).stores({
      dumps: '++id, createdAt, status',
      drafts: 'id',
      settings: 'key',
    });
  }
}

export const db = new MindspaceDB();
