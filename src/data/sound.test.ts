import { afterEach, describe, expect, it, vi } from 'vitest';
import { MIN_ITERATIONS } from '../lib/backupCrypto';
import { exportBackup, restoreBackup } from './backup';
import { db, type Thought } from './db';
import { saveDump } from './dumps';
import { getHistory, editThought } from './history';
import { chooseOutcome, getThoughts, saveThoughts } from './thoughts';

/** A damaged record is still shown and saved, with everything in it that can be read (H-08, H-31). */
const PASS = 'a long enough passphrase';
const backup = () => exportBackup(PASS, db, Date.now, MIN_ITERATIONS);
async function entry(texts: string[]) {
  const id = await saveDump(texts.join('. '), 'typed');
  await saveThoughts(id, texts);
  return { id, thoughts: await getThoughts(id) };
}
const idOf = (t: Thought | undefined) => t?.id ?? -1;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('damaged entries (REV8-7, REV8-8)', () => {
  it.each([
    ['how it felt after', { lighter: 'maybe' }],
    ['where it came from', { source: 7 }],
    ['whether it is sorted', { status: 'half' }],
    ['when it was written', { createdAt: 'yesterday' }],
    ['a time no calendar has', { createdAt: 9e15 }],
  ])('keep their words, in History and in a backup: %s', async (_, damage) => {
    const { id } = await entry(['Rent is due']);
    await entry(['Slides']);
    await db.dumps.update(id, damage as never);
    const shown = await getHistory();
    expect(shown.map((h) => h.dump.text).sort()).toEqual(['Rent is due', 'Slides']);
    expect(shown.every((h) => Number.isFinite(new Date(h.dump.createdAt).getTime()))).toBe(true);
    const { file, leftOut } = await backup();
    expect(leftOut).toBe(0);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    await restoreBackup(file, PASS);
    expect((await db.dumps.toArray()).map((d) => d.text).sort()).toEqual(['Rent is due', 'Slides']);
  });

  it('without a date come last, never on top of today', async () => {
    const { id } = await entry(['Rent is due']);
    await entry(['Slides']);
    await db.dumps.update(id, { createdAt: null as never });
    expect((await getHistory()).map((h) => h.dump.text)).toEqual(['Slides', 'Rent is due']);
  });

  it('are still to be sorted when that can’t be read, so that nothing goes unasked', async () => {
    const { id } = await entry(['Rent is due']);
    await db.dumps.update(id, { status: {} as never });
    expect((await getHistory())[0]?.dump.status).toBe('unsorted');
  });

  it('whose words are lost take them from their thoughts, in a backup too', async () => {
    const { id } = await entry(['Rent is due', 'Slides']);
    await db.dumps.update(id, { text: null as never });
    const { file, leftOut } = await backup();
    expect(leftOut).toBe(0);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    await restoreBackup(file, PASS);
    expect((await db.dumps.toArray())[0]?.text).toContain('Rent is due');
    expect((await db.thoughts.toArray()).map((t) => t.text)).toEqual(['Rent is due', 'Slides']);
  });

  it('that can’t be saved in full are counted', async () => {
    await entry(['Slides']);
    const { id, thoughts } = await entry(['Rent is due', 'Tax']);
    await db.thoughts.update(idOf(thoughts[1]), { text: 5 as never });
    await db.dumps.add({ createdAt: 5, status: 'unsorted', source: 'typed' } as never);
    const { leftOut } = await backup();
    expect(leftOut).toBe(2);
    expect(await db.dumps.get(id)).toBeDefined();
  });
});

describe('damaged thoughts (REV8-7)', () => {
  it('keep their words and come after the ones that know their place', async () => {
    const { thoughts } = await entry(['One', 'Two', 'Three']);
    await db.thoughts.update(idOf(thoughts[0]), { position: 'first', createdAt: null } as never);
    expect((await getHistory())[0]?.thoughts.map((t) => t.text)).toEqual(['Two', 'Three', 'One']);
    expect((await backup()).leftOut).toBe(0);
  });

  it('can still have their words corrected', async () => {
    const { thoughts } = await entry(['Rent is due', 'Slides']);
    const id = idOf(thoughts[0]);
    await db.thoughts.update(id, { updatedAt: 'nonsense' as never });
    await editThought(id, 'Rent is paid');
    expect((await db.thoughts.get(id))?.text).toBe('Rent is paid');
  });

  it('of a way out nobody can read are asked about again', async () => {
    const { thoughts } = await entry(['Rent is due']);
    const id = idOf(thoughts[0]);
    await chooseOutcome(id, 'act', true);
    await db.thoughts.update(id, { outcome: 'nonsense' as never });
    expect((await getHistory())[0]?.thoughts[0]?.outcome).toBeNull();
  });
});
