import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { MAX_STEP_LENGTH } from '../domain/feelings';
import { db, MindspaceDB } from './db';
import { saveDump } from './dumps';
import { keepStepWords, ResponseValidationError, saveKindWords, saveResponse } from './responses';
import { changeOutcome } from './history';
import { chooseOutcome, getThoughts, saveThoughts } from './thoughts';

async function oneThought() {
  const dumpId = await saveDump('A worry', 'typed');
  await saveThoughts(dumpId, ['A worry']);
  const [thought] = await getThoughts(dumpId);
  if (thought?.id === undefined) throw new Error('no thought');
  return thought.id;
}

describe('saveResponse', () => {
  it('saves each kind of response with a timestamp', async () => {
    const id = await oneThought();
    await saveResponse(
      id,
      { kind: 'act', step: '  Open the slides file ', stepDone: false },
      db,
      () => 5,
    );
    expect(await db.thoughts.get(id)).toMatchObject({
      step: 'Open the slides file',
      stepDone: false,
      respondedAt: 5,
    });
    await saveResponse(id, { kind: 'plan', plannedFor: 10_000 }, db, () => 6);
    expect((await db.thoughts.get(id))?.plannedFor).toBe(10_000);
    await saveResponse(id, { kind: 'soothe', feeling: 'anxious', breathed: true, grounded: null });
    expect(await db.thoughts.get(id)).toMatchObject({
      feeling: 'anxious',
      breathed: true,
      grounded: null,
    });
    // Grounding instead of breathing (F3).
    await saveResponse(id, { kind: 'soothe', feeling: null, breathed: null, grounded: true });
    expect(await db.thoughts.get(id)).toMatchObject({
      feeling: null,
      breathed: null,
      grounded: true,
    });
    await saveResponse(id, { kind: 'release' }, db, () => 9);
    expect((await db.thoughts.get(id))?.respondedAt).toBe(9);
  });

  it('starts new thoughts with every response field empty', async () => {
    const id = await oneThought();
    expect(await db.thoughts.get(id)).toMatchObject({
      step: null,
      stepDone: null,
      plannedFor: null,
      feeling: null,
      breathed: null,
      grounded: null,
      respondedAt: null,
    });
  });

  it('refuses empty or long steps, past plans, unknown feelings and unknown thoughts', async () => {
    const id = await oneThought();
    const bad = [
      saveResponse(id, { kind: 'act', step: '   ', stepDone: false }),
      saveResponse(id, { kind: 'act', step: 'x'.repeat(201), stepDone: false }),
      saveResponse(id, { kind: 'plan', plannedFor: 1 }, db, () => 10_000_000),
      // @ts-expect-error: testing a value from outside the type system
      saveResponse(id, { kind: 'soothe', feeling: '<script>', breathed: false, grounded: null }),
      // Soothe is one way to settle at a time.
      saveResponse(id, { kind: 'soothe', feeling: null, breathed: true, grounded: true }),
      saveResponse(999_999, { kind: 'release' }),
    ];
    for (const p of bad) await expect(p).rejects.toBeInstanceOf(ResponseValidationError);
    expect((await db.thoughts.get(id))?.respondedAt).toBeNull();
  });
});

describe('schema v2 → v3 migration', () => {
  it('keeps thoughts and adds the response fields as null', async () => {
    const name = 'mindspace-v3-migration-test';
    const v2 = new Dexie(name);
    v2.version(1).stores({ dumps: '++id, createdAt, status', drafts: 'id', settings: 'key' });
    v2.version(2).stores({ thoughts: '++id, dumpId, [dumpId+position]' });
    await v2.table('thoughts').add({ dumpId: 1, position: 0, text: 'old', outcome: 'plan' });
    v2.close();

    const v3 = new MindspaceDB(name);
    await v3.open();
    expect(v3.verno).toBe(3);
    expect(await v3.thoughts.toArray()).toEqual([
      expect.objectContaining({
        text: 'old',
        outcome: 'plan',
        step: null,
        plannedFor: null,
        respondedAt: null,
      }),
    ]);
    v3.close();
    await Dexie.delete(name);
  });
});

describe('a plan’s first step and kind words (R30, R31)', () => {
  it('keeps, replaces and clears a plan’s first step', async () => {
    const id = await oneThought();
    const plan = { kind: 'plan', plannedFor: 10_000 } as const;
    await saveResponse(id, { ...plan, step: ' opening the letter ' }, db, () => 5);
    expect((await db.thoughts.get(id))?.step).toBe('opening the letter');
    await saveResponse(id, plan, db, () => 6);
    expect((await db.thoughts.get(id))?.step).toBe('opening the letter');
    await saveResponse(id, { ...plan, step: '  ' }, db, () => 7);
    expect((await db.thoughts.get(id))?.step).toBeNull();
    await expect(saveResponse(id, { ...plan, step: 'x'.repeat(201) }, db, () => 8)).rejects.toThrow(
      ResponseValidationError,
    );
  });

  it('keeps kind words without marking the thought as done, and takes them away again', async () => {
    const id = await oneThought();
    await chooseOutcome(id, 'release', true);
    await saveKindWords(id, ' You did your best. ', db, () => 9);
    expect(await db.thoughts.get(id)).toMatchObject({
      step: 'You did your best.',
      stepFor: 'release',
      stepDone: null,
      respondedAt: null,
      updatedAt: 9,
    });
    await saveKindWords(id, '   ');
    expect((await db.thoughts.get(id))?.step).toBeNull();
    await expect(saveKindWords(id, 'x'.repeat(201))).rejects.toThrow(ResponseValidationError);
    await expect(saveKindWords(999, 'Hello')).rejects.toThrow('No thought 999');
  });

  it('keeps a step as it is typed without calling it done, and never after that (H-30)', async () => {
    const id = await oneThought();
    const step = async () => (await db.thoughts.get(id))?.step;
    await keepStepWords(id, 'Open the');
    expect(await step()).toBeNull(); // No way out yet: nothing that it could belong to.
    await chooseOutcome(id, 'act', true);
    await keepStepWords(id, '  Open the ');
    expect(await db.thoughts.get(id)).toMatchObject({
      step: 'Open the',
      stepFor: 'act',
      stepDone: null,
      respondedAt: null,
    });
    await keepStepWords(id, 'a'.repeat(MAX_STEP_LENGTH + 1));
    expect(await step()).toBe('Open the');
    await keepStepWords(id, ' ');
    expect(await db.thoughts.get(id)).toMatchObject({ step: null, stepFor: null });

    await saveResponse(id, { kind: 'act', step: 'Open the file', stepDone: false });
    await keepStepWords(id, 'Open the fi');
    expect(await step()).toBe('Open the file');
  });

  it('never puts kind words over a small step chosen in another tab (REV6-20)', async () => {
    const id = await oneThought();
    await chooseOutcome(id, 'act', true);
    await saveResponse(id, { kind: 'act', step: 'Open the form', stepDone: false });
    await expect(saveKindWords(id, 'Be kind')).rejects.toThrow(ResponseValidationError);
    expect(await db.thoughts.get(id)).toMatchObject({ step: 'Open the form', stepFor: 'act' });
  });

  it('letting go of a thought that was a small step doesn’t turn the step into kind words', async () => {
    const id = await oneThought();
    await chooseOutcome(id, 'act', true);
    await saveResponse(id, { kind: 'act', step: 'Open the form', stepDone: true });
    await changeOutcome(id, 'release');
    expect(await db.thoughts.get(id)).toMatchObject({ step: 'Open the form', stepFor: 'act' });
    await saveResponse(id, { kind: 'release' });
    expect(await db.thoughts.get(id)).toMatchObject({
      step: null,
      stepDone: true,
      stepFor: 'release',
    });
  });
});
