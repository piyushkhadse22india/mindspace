import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { db, MindspaceDB } from './db';
import { saveDump } from './dumps';
import {
  chooseOutcome,
  findUnsortedDump,
  getThoughts,
  saveAnswers,
  saveThoughts,
  summarise,
  ThoughtsValidationError,
} from './thoughts';

async function dumpWithThoughts(texts: string[]) {
  const dumpId = await saveDump(texts.join(' '), 'typed');
  await saveThoughts(dumpId, texts);
  return { dumpId, thoughts: await getThoughts(dumpId) };
}

describe('saveThoughts', () => {
  it('stores normalised thoughts in order with no answers', async () => {
    const { thoughts } = await dumpWithThoughts([' Rent ', 'Exam\r\nresults']);
    expect(thoughts.map((t) => [t.position, t.text, t.outcome, t.influence])).toEqual([
      [0, 'Rent', null, null],
      [1, 'Exam\nresults', null, null],
    ]);
  });

  it('replaces earlier thoughts for the same dump only', async () => {
    const a = await dumpWithThoughts(['one thing', 'two things']);
    const b = await dumpWithThoughts(['other dump']);
    await saveThoughts(a.dumpId, ['merged thing']);
    expect((await getThoughts(a.dumpId)).map((t) => t.text)).toEqual(['merged thing']);
    expect((await getThoughts(b.dumpId)).map((t) => t.text)).toEqual(['other dump']);
  });

  it('rejects empty lists, empty thoughts, too many thoughts and unknown dumps', async () => {
    const dumpId = await saveDump('x', 'typed');
    await expect(saveThoughts(dumpId, [])).rejects.toBeInstanceOf(ThoughtsValidationError);
    await expect(saveThoughts(dumpId, ['ok', '  '])).rejects.toBeInstanceOf(
      ThoughtsValidationError,
    );
    await expect(saveThoughts(dumpId, Array(13).fill('t'))).rejects.toBeInstanceOf(
      ThoughtsValidationError,
    );
    await expect(saveThoughts(9999, ['ok'])).rejects.toBeInstanceOf(ThoughtsValidationError);
    expect(await getThoughts(dumpId)).toEqual([]);
  });
});

describe('answers and outcomes', () => {
  it('saves partial answers and marks the dump sorted once every thought has a way out', async () => {
    const { dumpId, thoughts } = await dumpWithThoughts(['first worry', 'second worry']);
    const [first, second] = thoughts;
    if (!first?.id || !second?.id) throw new Error('missing ids');

    await saveAnswers(first.id, { influence: 'yes' });
    expect((await db.thoughts.get(first.id))?.influence).toBe('yes');

    expect(await chooseOutcome(first.id, 'plan', true)).toBe(false);
    expect((await db.dumps.get(dumpId))?.status).toBe('unsorted');

    expect(await chooseOutcome(second.id, 'release', false)).toBe(true);
    expect((await db.dumps.get(dumpId))?.status).toBe('sorted');
    expect(summarise(await getThoughts(dumpId))).toEqual({
      act: 0,
      plan: 1,
      soothe: 0,
      release: 1,
    });
  });

  it('refuses an unknown thought', async () => {
    await expect(chooseOutcome(424242, 'act', true)).rejects.toBeInstanceOf(
      ThoughtsValidationError,
    );
  });
});

describe('findUnsortedDump', () => {
  it('returns the most recent unsorted dump and whether it has thoughts', async () => {
    expect(await findUnsortedDump()).toBeNull();
    const older = await saveDump('older', 'typed');
    const newer = await saveDump('newer', 'typed');
    await db.dumps.update(older, { createdAt: 1 });
    expect(await findUnsortedDump()).toEqual({ dumpId: newer, separated: false });
    await saveThoughts(newer, ['newer']);
    expect(await findUnsortedDump()).toEqual({ dumpId: newer, separated: true });
  });
});

describe('schema migration', () => {
  it('opens a version 1 database and keeps its dumps', async () => {
    const name = 'mindspace-migration-test';
    const v1 = new Dexie(name);
    v1.version(1).stores({ dumps: '++id, createdAt, status', drafts: 'id', settings: 'key' });
    await v1
      .table('dumps')
      .add({ text: 'from v1', source: 'typed', status: 'unsorted', createdAt: 1 });
    v1.close();

    const v2 = new MindspaceDB(name);
    await v2.open();
    expect(v2.verno).toBe(3);
    expect((await v2.dumps.toArray()).map((d) => d.text)).toEqual(['from v1']);
    expect(await v2.thoughts.count()).toBe(0);
    v2.close();
    await Dexie.delete(name);
  });
});
