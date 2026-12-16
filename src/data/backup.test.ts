import { describe, expect, it } from 'vitest';
import { MIN_ITERATIONS, encryptBackup } from '../lib/backupCrypto';
import { BackupContentError, exportBackup, parsePayload, restoreBackup } from './backup';
import { db } from './db';
import { saveDump } from './dumps';
import { saveResponse } from './responses';
import { chooseOutcome, getThoughts, saveThoughts } from './thoughts';

const PASS = 'a long enough passphrase';

async function seed() {
  const a = await saveDump('Slides for Monday. Rent is due.', 'typed');
  await saveThoughts(a, ['Slides for Monday.', 'Rent is due.']);
  const [first] = await getThoughts(a);
  if (first?.id === undefined) throw new Error('no thought');
  await chooseOutcome(first.id, 'plan', true);
  await saveResponse(first.id, { kind: 'plan', plannedFor: Date.now() + 86_400_000 });
  await saveDump('Unsorted worry', 'voice');
}

describe('backup and restore', () => {
  it('restores everything into an empty device, keeping thought links', async () => {
    await seed();
    const file = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);

    expect(await restoreBackup(file, PASS)).toEqual({ added: 2, skipped: 0 });
    const dumps = await db.dumps.toArray();
    expect(dumps.map((d) => d.text).sort()).toEqual([
      'Slides for Monday. Rent is due.',
      'Unsorted worry',
    ]);
    const sorted = dumps.find((d) => d.text.startsWith('Slides'));
    const thoughts = await getThoughts(sorted?.id ?? -1);
    expect(thoughts.map((t) => [t.text, t.outcome])).toEqual([
      ['Slides for Monday.', 'plan'],
      ['Rent is due.', null],
    ]);
    expect(thoughts[0]?.plannedFor).toBeGreaterThan(Date.now());
  });

  it('merges without duplicates and never deletes', async () => {
    await seed();
    const file = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await saveDump('Only on this device', 'typed');
    expect(await restoreBackup(file, PASS)).toEqual({ added: 0, skipped: 2 });
    expect(await db.dumps.count()).toBe(3);
    expect(await db.thoughts.count()).toBe(2);
  });

  it('changes nothing when the passphrase is wrong', async () => {
    await seed();
    const file = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await db.dumps.clear();
    await expect(restoreBackup(file, 'not the passphrase')).rejects.toThrow();
    expect(await db.dumps.count()).toBe(0);
  });

  it('rejects malformed records inside a correctly encrypted file', async () => {
    const bad = JSON.stringify({
      schemaVersion: 3,
      exportedAt: 1,
      dumps: [
        { id: 1, text: 'x', source: 'typed', status: 'unsorted', createdAt: 1, extra: '<script>' },
      ],
      thoughts: [{ dumpId: 1, position: 0, text: 'x', outcome: 'explode' }],
    });
    const file = await encryptBackup(bad, PASS, MIN_ITERATIONS);
    await expect(restoreBackup(file, PASS)).rejects.toBeInstanceOf(BackupContentError);
    expect(await db.dumps.count()).toBe(0);
  });
});

describe('parsePayload', () => {
  const dump = { id: 1, text: 'x', source: 'typed', status: 'unsorted', createdAt: 1 };

  it('keeps a valid lighter answer and refuses anything else', () => {
    const ok = parsePayload(
      JSON.stringify({ schemaVersion: 3, dumps: [{ ...dump, lighter: true }], thoughts: [] }),
    );
    expect(ok.dumps[0]?.lighter).toBe(true);
    expect(() =>
      parsePayload(
        JSON.stringify({ schemaVersion: 3, dumps: [{ ...dump, lighter: 'yes' }], thoughts: [] }),
      ),
    ).toThrow('invalid lighter');
  });

  it('drops unknown fields', () => {
    const p = parsePayload(
      JSON.stringify({ schemaVersion: 3, dumps: [{ ...dump, evil: 1 }], thoughts: [] }),
    );
    expect(p.dumps[0]).toEqual(dump);
  });

  it.each([
    ['not json', 'not valid'],
    [JSON.stringify({ schemaVersion: 99, dumps: [], thoughts: [] }), 'newer version'],
    [
      JSON.stringify({ schemaVersion: 3, dumps: [{ ...dump, text: '' }], thoughts: [] }),
      'invalid text',
    ],
    [
      JSON.stringify({ schemaVersion: 3, dumps: [{ ...dump, source: 'x' }], thoughts: [] }),
      'invalid source',
    ],
    [JSON.stringify({ schemaVersion: 3, dumps: 'nope', thoughts: [] }), 'not valid'],
  ])('rejects %s', (json, message) => {
    expect(() => parsePayload(json)).toThrow(message);
  });
});
