import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { db, MindspaceDB } from './db';
import { saveDump } from './dumps';
import { keepStepWords, saveKindWords, saveResponse } from './responses';
import {
  chooseOutcome,
  findUnsortedDump,
  getThoughts,
  isThoughtDone,
  saveAnswers,
  saveThoughts,
  settleDump,
  skipStep,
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

  it('keeps answers, way out and step for thoughts whose text is unchanged', async () => {
    const { dumpId, thoughts } = await dumpWithThoughts(['keep me', 'edit me']);
    const [keep, edit] = thoughts;
    if (!keep?.id || !edit?.id) throw new Error('missing ids');
    await saveAnswers(keep.id, { influence: 'yes', timing: 'later' });
    await chooseOutcome(keep.id, 'plan', true);
    await saveResponse(keep.id, { kind: 'plan', plannedFor: Date.now() + 3_600_000 });
    await chooseOutcome(edit.id, 'act', true);

    await saveThoughts(dumpId, ['keep me', 'edited now']);
    const [kept, edited] = await getThoughts(dumpId);
    expect(kept).toMatchObject({ text: 'keep me', influence: 'yes', outcome: 'plan' });
    expect(kept?.plannedFor).not.toBeNull();
    expect(kept?.respondedAt).not.toBeNull();
    expect(edited).toMatchObject({ text: 'edited now', outcome: null, respondedAt: null });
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
  it('saves partial answers; the dump is sorted only once every step is done or skipped', async () => {
    const { dumpId, thoughts } = await dumpWithThoughts(['first worry', 'second worry']);
    const [first, second] = thoughts;
    if (!first?.id || !second?.id) throw new Error('missing ids');

    await saveAnswers(first.id, { influence: 'yes' });
    expect((await db.thoughts.get(first.id))?.influence).toBe('yes');

    await chooseOutcome(first.id, 'plan', true);
    await chooseOutcome(second.id, 'release', false);
    // Every thought has a way out, but the steps are still open (QA-1).
    expect(await settleDump(dumpId)).toBe(false);
    expect((await db.dumps.get(dumpId))?.status).toBe('unsorted');

    await skipStep(first.id);
    expect(await settleDump(dumpId)).toBe(false);
    await saveResponse(second.id, { kind: 'release' });
    expect(await settleDump(dumpId)).toBe(true);
    expect((await db.dumps.get(dumpId))?.status).toBe('sorted');
    expect(summarise(await getThoughts(dumpId))).toEqual({
      act: 0,
      plan: 0,
      soothe: 0,
      release: 1,
    });
  });

  it('the summary only says what was done, never a skipped step (A11Y3-1)', async () => {
    const ways = ['act', 'plan', 'soothe', 'release'] as const;
    const { dumpId, thoughts } = await dumpWithThoughts(ways.map((w) => `a worry to ${w}`));
    const idOf = (i: number) => {
      const id = thoughts[i]?.id;
      if (!id) throw new Error('missing id');
      return id;
    };
    for (const [i, way] of ways.entries()) {
      await chooseOutcome(idOf(i), way, true);
      await skipStep(idOf(i));
    }
    const none = { act: 0, plan: 0, soothe: 0, release: 0 };
    expect(summarise(await getThoughts(dumpId))).toEqual(none);

    await saveResponse(idOf(0), { kind: 'act', step: 'Write one line', stepDone: false });
    await saveResponse(idOf(1), { kind: 'plan', plannedFor: Date.now() + 3_600_000 });
    await saveResponse(idOf(2), {
      kind: 'soothe',
      feeling: 'sad',
      breathed: null,
      grounded: null,
    });
    await saveResponse(idOf(3), { kind: 'release' });
    expect(summarise(await getThoughts(dumpId))).toEqual({
      act: 1,
      plan: 1,
      soothe: 1,
      release: 1,
    });
  });

  it('skipping leaves words begun in the box unsaid, unless they are to be kept (H-30)', async () => {
    const { thoughts } = await dumpWithThoughts(['one', 'two', 'three']);
    const [one, two, three] = thoughts.map((t) => t.id ?? 0);
    if (!one || !two || !three) throw new Error('no thoughts');
    for (const id of [one, two]) {
      await chooseOutcome(id, 'act', true);
      await keepStepWords(id, 'Open the fi');
    }
    await chooseOutcome(three, 'release', true);
    await saveKindWords(three, 'It will pass');
    await skipStep(one);
    await skipStep(two, { keepWords: true });
    await skipStep(three);
    const steps = (await db.thoughts.toArray()).map((t) => [t.step, t.stepFor ?? null]);
    // Words said to a friend were kept with their own button: skipping the leaf leaves them.
    expect(steps).toEqual([
      [null, null],
      ['Open the fi', 'act'],
      ['It will pass', 'release'],
    ]);
    // Begun, not done: the close never counts them as a small step.
    expect(summarise(await db.thoughts.toArray()).act).toBe(0);
  });

  it('choosing again clears the earlier step, so an old plan never lingers', async () => {
    const { thoughts } = await dumpWithThoughts(['a worry']);
    const [t] = thoughts;
    if (!t?.id) throw new Error('missing id');
    await chooseOutcome(t.id, 'plan', true);
    await saveResponse(t.id, { kind: 'plan', plannedFor: Date.now() + 3_600_000 });
    expect(isThoughtDone((await db.thoughts.get(t.id)) ?? t)).toBe(true);
    await chooseOutcome(t.id, 'act', false);
    const after = await db.thoughts.get(t.id);
    expect(after).toMatchObject({ outcome: 'act', plannedFor: null, respondedAt: null });
    expect(isThoughtDone(after ?? t)).toBe(false);
  });

  it('refuses an unknown thought', async () => {
    await expect(chooseOutcome(424242, 'act', true)).rejects.toBeInstanceOf(
      ThoughtsValidationError,
    );
    await expect(skipStep(424242)).rejects.toBeInstanceOf(ThoughtsValidationError);
  });
});

describe('findUnsortedDump', () => {
  it('returns the most recent unsorted dump and whether it has thoughts', async () => {
    expect(await findUnsortedDump()).toBeNull();
    const older = await saveDump('older', 'typed');
    const newer = await saveDump('newer', 'typed');
    await db.dumps.update(older, { createdAt: 1 });
    expect(await findUnsortedDump()).toEqual({
      dumpId: newer,
      separated: false,
      needsSafetyCheck: false,
    });
    await saveThoughts(newer, ['newer']);
    expect(await findUnsortedDump()).toEqual({
      dumpId: newer,
      separated: true,
      needsSafetyCheck: false,
    });
  });

  it('says when the safety question comes first, for the entry or any thought in it (QA2-2)', async () => {
    const id = await saveDump('I want to die', 'typed');
    expect(await findUnsortedDump()).toMatchObject({ dumpId: id, needsSafetyCheck: true });
    const other = await saveDump('bad day', 'typed', db, () => Date.now() + 1_000);
    await saveThoughts(other, ['bad day', 'I want to kill myself']);
    expect(await findUnsortedDump()).toMatchObject({ dumpId: other, needsSafetyCheck: true });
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
