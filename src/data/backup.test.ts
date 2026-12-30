import { describe, expect, it } from 'vitest';
import { BackupError, MAX_BACKUP_BYTES, MIN_ITERATIONS, encryptBackup } from '../lib/backupCrypto';
import {
  BackupContentError,
  exportBackup,
  parsePayload,
  restoreBackup,
  restoreBackupFile,
} from './backup';
import { db } from './db';
import { getHistory } from './history';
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
    const { file } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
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

  it('leaves a damaged record out, so the rest can always be restored', async () => {
    await seed();
    const [damaged] = await getThoughts((await db.dumps.toCollection().first())?.id ?? 0);
    await db.thoughts.update(damaged?.id ?? 0, { outcome: 'nonsense' as never });
    await db.dumps.bulkAdd([
      { createdAt: 5, status: 'unsorted', source: 'typed' },
      { createdAt: 6, status: 'unsorted', source: 'typed', text: '  ' },
    ] as never[]);
    const { file } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    expect(await restoreBackup(file, PASS)).toEqual({ added: 2, skipped: 0 });
    // A field that can't be true goes; the words it was beside stay.
    expect((await db.thoughts.toArray()).map((t) => [t.text, t.outcome])).toEqual([
      ['Slides for Monday.', null],
      ['Rent is due.', null],
    ]);
  });

  it('merges without duplicates and never deletes', async () => {
    await seed();
    const { file } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await saveDump('Only on this device', 'typed');
    expect(await restoreBackup(file, PASS)).toEqual({ added: 0, skipped: 2 });
    expect(await db.dumps.count()).toBe(3);
    expect(await db.thoughts.count()).toBe(2);
  });

  it('changes nothing when the passphrase is wrong', async () => {
    await seed();
    const { file } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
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

  it('refuses times no calendar can show, which would blank the screens (SEC2-9)', () => {
    const dump = { id: 1, text: 'x', source: 'typed', status: 'unsorted', createdAt: 5 };
    const parse = (createdAt: number) =>
      parsePayload(
        JSON.stringify({ schemaVersion: 3, dumps: [{ ...dump, createdAt }], thoughts: [] }),
      );
    expect(parse(5).dumps).toHaveLength(1);
    for (const bad of [1e300, -1, 4_102_444_800_000]) {
      expect(() => parse(bad)).toThrow(/invalid createdAt/);
    }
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

describe('restoring crafted or damaged files (SEC-10, SEC-11)', () => {
  const dump = (id: number, text: string, createdAt = id) => ({
    id,
    text,
    source: 'typed',
    status: 'unsorted',
    createdAt,
  });
  const thought = (dumpId: number, text: string, position = 0) => ({
    dumpId,
    position,
    text,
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
    respondedAt: null,
    createdAt: 1,
    updatedAt: 1,
  });
  const fileOf = (dumps: unknown[], thoughts: unknown[]) =>
    encryptBackup(JSON.stringify({ schemaVersion: 3, dumps, thoughts }), PASS, MIN_ITERATIONS);

  it('refuses two unloads with one id instead of attaching thoughts to the wrong one', async () => {
    const file = await fileOf(
      [dump(7, 'dump A'), dump(7, 'dump B')],
      [thought(7, 'belongs to A'), thought(7, 'belongs to B', 1)],
    );
    await expect(restoreBackup(file, PASS)).rejects.toBeInstanceOf(BackupContentError);
    expect(await db.dumps.count()).toBe(0);
    expect(await db.thoughts.count()).toBe(0);
  });

  it('round-trips a grounded Soothe response (F3)', async () => {
    const a = await saveDump('Can’t switch off', 'typed');
    await saveThoughts(a, ['Can’t switch off']);
    const [t] = await getThoughts(a);
    if (t?.id === undefined) throw new Error('no thought');
    await chooseOutcome(t.id, 'soothe', true);
    await saveResponse(t.id, { kind: 'soothe', feeling: 'tired', breathed: null, grounded: true });
    const { file } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);

    expect(await restoreBackup(file, PASS)).toEqual({ added: 1, skipped: 0 });
    const [restored] = await db.thoughts.toArray();
    expect(restored).toMatchObject({ feeling: 'tired', breathed: null, grounded: true });
  });

  it('restores backups made before grounding existed, without adding the field', async () => {
    // thought() has no grounded key, like every backup made before F3.
    const file = await fileOf([dump(1, 'old backup')], [thought(1, 'old thought')]);
    expect(await restoreBackup(file, PASS)).toEqual({ added: 1, skipped: 0 });
    const [restored] = await db.thoughts.toArray();
    expect(restored?.text).toBe('old thought');
    expect(restored && 'grounded' in restored).toBe(false);
    // History treats the missing field as "not grounded".
    expect((await getHistory())[0]?.thoughts[0]?.grounded ?? null).toBeNull();
  });

  it('keeps a null or boolean grounded and refuses anything else', async () => {
    for (const grounded of [null, false, true]) {
      const p = parsePayload(
        JSON.stringify({
          schemaVersion: 3,
          dumps: [dump(1, 'x')],
          thoughts: [{ ...thought(1, 'y'), grounded }],
        }),
      );
      expect(p.thoughts[0]?.grounded).toBe(grounded);
    }
    const bad = await fileOf([dump(1, 'x')], [{ ...thought(1, 'y'), grounded: 'yes' }]);
    await expect(restoreBackup(bad, PASS)).rejects.toThrow('invalid grounded');
    expect(await db.dumps.count()).toBe(0);
  });

  it('normalises restored text like a normal save, and counts what it added', async () => {
    const file = await fileOf(
      [dump(1, '  dump A\u0007\r\nsecond line  '), dump(2, 'dump B')],
      [thought(1, 'one\u0000 thought'), { ...thought(1, 'two', 1), step: ' Call\u009b them ' }],
    );
    expect(await restoreBackup(file, PASS)).toEqual({ added: 2, skipped: 0 });
    const history = await getHistory();
    const a = history.find((h) => h.dump.text.startsWith('dump A'));
    expect(a?.dump.text).toBe('dump A\nsecond line');
    expect(a?.thoughts.map((t) => [t.text, t.step])).toEqual([
      ['one thought', null],
      ['two', 'Call them'],
    ]);
  });

  it('refuses text that is empty once normalised', async () => {
    await expect(restoreBackup(await fileOf([dump(1, '\u0007 \u0008')], []), PASS)).rejects.toThrow(
      'invalid text',
    );
    const blankStep = { ...thought(1, 'fine'), step: '  \u0000 ' };
    await expect(restoreBackup(await fileOf([dump(1, 'fine')], [blankStep]), PASS)).rejects.toThrow(
      'invalid step',
    );
  });

  it('skips thoughts whose unload is not in the file', async () => {
    const file = await fileOf([dump(1, 'only one')], [thought(1, 'kept'), thought(9, 'orphan')]);
    expect(await restoreBackup(file, PASS)).toEqual({ added: 1, skipped: 0 });
    expect((await db.thoughts.toArray()).map((t) => t.text)).toEqual(['kept']);
  });

  it('checks the file size before reading the file', async () => {
    let read = false;
    const huge = {
      size: MAX_BACKUP_BYTES + 1,
      text: () => {
        read = true;
        return Promise.resolve('');
      },
    } as unknown as Blob;
    await expect(restoreBackupFile(huge, PASS)).rejects.toMatchObject({ code: 'too-large' });
    await expect(restoreBackupFile(huge, PASS)).rejects.toBeInstanceOf(BackupError);
    expect(read).toBe(false);
  });

  it('restores from a picked file', async () => {
    await seed();
    const { file: text } = await exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    const file = new Blob([text], { type: 'application/json' });
    expect(await restoreBackupFile(file, PASS)).toEqual({ added: 2, skipped: 0 });
  });
});
