import type { DBCore, DBCoreMutateRequest, DBCoreTable, Middleware } from 'dexie';
import { looksSealed } from '../lib/appLockCrypto';

/**
 * Write guard for the app lock (ADR 0009, SEC-6, SEC-7). Runs inside every write transaction, so
 * it sees the lock record as it is when the write commits, not when the value was prepared:
 *
 * - while the lock is on, a private field may only be written sealed (no plain text at rest);
 * - while it is off, a private field may not be written as a sealed value (that value would have
 *   no key left anywhere and stay unreadable for good).
 *
 * Seal-then-write takes two steps (Web Crypto can't run inside an IndexedDB transaction), so
 * another tab can turn the lock on or off in between. The guard turns that race into a failed
 * write the person can simply retry; it never lets the wrong form reach the disk.
 *
 * Only values that change are checked, so leftovers from before this guard existed never block
 * an unrelated update (such as choosing an outcome).
 */
export const LOCK_RECORD_KEY = 'appLock';

/** The private text fields per table. Everything else is stored as it is. */
const PRIVATE_FIELDS: Readonly<Record<string, readonly string[]>> = {
  dumps: ['text'],
  drafts: ['text'],
  thoughts: ['text', 'step'],
};

/** A write raced with turning the app lock on or off in another tab. Nothing was written. */
export class LockChangedError extends Error {
  constructor() {
    super('The app lock changed while saving');
    this.name = 'LockChangedError';
  }
}

type Row = Record<string, unknown> | undefined;

function check(fields: readonly string[], lockOn: boolean, next: Row, previous: Row): void {
  if (!next) return;
  for (const field of fields) {
    const value = next[field];
    if (typeof value !== 'string' || previous?.[field] === value) continue;
    if (looksSealed(value) !== lockOn) throw new LockChangedError();
  }
}

function guardTable(table: DBCoreTable, settings: DBCoreTable): DBCoreTable {
  const fields = PRIVATE_FIELDS[table.name];
  if (!fields) return table;
  const { extractKey, outbound } = table.schema.primaryKey;
  return {
    ...table,
    async mutate(req: DBCoreMutateRequest) {
      if (req.type !== 'add' && req.type !== 'put') return table.mutate(req);
      const lockOn = (await settings.get({ trans: req.trans, key: LOCK_RECORD_KEY })) !== undefined;
      let previous: Row[] = [];
      if (req.type === 'put') {
        const keys = outbound || !extractKey ? (req.keys ?? []) : req.values.map(extractKey);
        const known = keys.filter((k) => k !== undefined);
        const rows = known.length ? await table.getMany({ trans: req.trans, keys: known }) : [];
        let i = 0;
        previous = keys.map((k) => (k === undefined ? undefined : (rows[i++] as Row)));
      }
      req.values.forEach((value, i) => {
        check(fields, lockOn, value as Row, previous[i]);
      });
      return table.mutate(req);
    },
  };
}

export const lockGuard: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'mindspaceLockGuard',
  create(down) {
    return {
      ...down,
      // Every write to a private table also locks the settings store, so the guard reads the
      // lock record in the same transaction as the write.
      transaction(stores, mode, options) {
        const widen =
          mode === 'readwrite' &&
          !stores.includes('settings') &&
          stores.some((s) => s in PRIVATE_FIELDS);
        return down.transaction(widen ? [...stores, 'settings'] : stores, mode, options);
      },
      table(name) {
        return guardTable(down.table(name), down.table('settings'));
      },
    };
  },
};
