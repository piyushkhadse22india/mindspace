import { describe, expect, it } from 'vitest';
import { db } from './db';
import { DRAFT_FALLBACK_KEY, saveDraft } from './drafts';
import { saveDump } from './dumps';
import { changeOutcome, deleteDump, deleteEverything, getComingUp, getHistory } from './history';
import { keepStepWords, saveResponse } from './responses';
import { getNightSetting, recordVoiceConsent, setNightSetting } from './settings';
import { chooseOutcome, findUnsortedDump, getThoughts, saveThoughts, skipStep } from './thoughts';

async function dumpWith(texts: string[]) {
  const id = await saveDump(texts.join(' '), 'typed');
  await saveThoughts(id, texts);
  return { id, thoughts: await getThoughts(id) };
}

describe('history', () => {
  it('lists unloads newest first with their thoughts in order', async () => {
    const older = await dumpWith(['Older one here', 'Older two here']);
    await db.dumps.update(older.id, { createdAt: 1 });
    const newer = await saveDump('Newer unsorted', 'typed');
    const history = await getHistory();
    expect(history.map((h) => h.dump.id)).toEqual([newer, older.id]);
    expect(history[1]?.thoughts.map((t) => t.text)).toEqual(['Older one here', 'Older two here']);
    expect(history[0]?.thoughts).toEqual([]);
  });

  it('lists coming-up plans from the start of today, soonest first', async () => {
    const { thoughts } = await dumpWith(['Plan A here', 'Plan B here', 'Plan C here']);
    const now = new Date(2026, 11, 16, 15, 0);
    const [a, b, c] = thoughts.map((t) => t.id ?? -1);
    await db.thoughts.update(a ?? -1, { plannedFor: new Date(2026, 11, 18, 9).getTime() });
    await db.thoughts.update(b ?? -1, { plannedFor: new Date(2026, 11, 16, 9).getTime() });
    await db.thoughts.update(c ?? -1, { plannedFor: new Date(2026, 11, 15, 9).getTime() });
    await db.thoughts.toCollection().modify({ outcome: 'plan' });
    expect((await getComingUp(now)).map((t) => t.text)).toEqual(['Plan B here', 'Plan A here']);
    // Moved to another way out: no longer coming up (QA2-10).
    await changeOutcome(b ?? -1, 'act');
    expect((await getComingUp(now)).map((t) => t.text)).toEqual(['Plan A here']);
  });

  it('opens an answered plan again when it is moved back to Plan (UX2-7)', async () => {
    const { thoughts } = await dumpWith(['Finish the form']);
    const id = thoughts[0]?.id ?? -1;
    await db.thoughts.update(id, {
      outcome: 'plan',
      plannedFor: 5,
      checkIn: 'rested',
      checkInAt: 6,
    });
    await changeOutcome(id, 'plan');
    expect(await db.thoughts.get(id)).toMatchObject({ checkIn: 'rested' });
    await changeOutcome(id, 'act');
    await changeOutcome(id, 'plan');
    expect(await db.thoughts.get(id)).toMatchObject({ checkIn: null, checkInAt: null });
  });

  it('changes a way out and marks the unload sorted when all have one', async () => {
    const { id, thoughts } = await dumpWith(['Just one thought']);
    const [t] = thoughts;
    await saveResponse(t?.id ?? -1, { kind: 'release' });
    await changeOutcome(t?.id ?? -1, 'soothe');
    expect(await db.thoughts.get(t?.id ?? -1)).toMatchObject({
      outcome: 'soothe',
      tookSuggestion: false,
    });
    expect((await db.dumps.get(id))?.status).toBe('sorted');
  });

  it('changing a way out never puts away a question that is still to be asked (REV8-9)', async () => {
    const { id, thoughts } = await dumpWith(['Slides for Monday', 'Rent is due soon']);
    const [first, second] = thoughts.map((t) => t.id ?? -1);
    // Begun in the box of a step, and never reached: neither is done.
    await chooseOutcome(first ?? -1, 'act', true);
    await keepStepWords(first ?? -1, 'I want to die');
    await chooseOutcome(second ?? -1, 'plan', true);
    await changeOutcome(first ?? -1, 'plan');
    expect((await db.dumps.get(id))?.status).toBe('unsorted');
    // The other one done: words begun in this one still wait.
    await skipStep(second ?? -1);
    await changeOutcome(first ?? -1, 'soothe');
    expect((await db.dumps.get(id))?.status).toBe('unsorted');
    expect(await findUnsortedDump()).toMatchObject({ dumpId: id, needsSafetyCheck: true });
  });

  it('deletes one unload with its thoughts only', async () => {
    const a = await dumpWith(['Delete me please']);
    const b = await dumpWith(['Keep me please']);
    await deleteDump(a.id);
    expect(await db.dumps.get(a.id)).toBeUndefined();
    expect(await getThoughts(a.id)).toEqual([]);
    expect(await getThoughts(b.id)).toHaveLength(1);
  });

  it('deletes everything', async () => {
    await dumpWith(['Something here']);
    await saveDraft('draft', false);
    await recordVoiceConsent();
    await setNightSetting('off');
    // The copy written as a page closes is outside the database (SEC2-9).
    localStorage.setItem(DRAFT_FALLBACK_KEY, '{"text":"left behind"}');
    await deleteEverything();
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();
    const counts = await Promise.all([
      db.dumps.count(),
      db.thoughts.count(),
      db.drafts.count(),
      db.settings.count(),
    ]);
    expect(counts).toEqual([0, 0, 0, 0]);
  });
});

describe('night setting', () => {
  it('defaults to automatic and remembers a change', async () => {
    expect(await getNightSetting()).toBe('auto');
    await setNightSetting('off');
    expect(await getNightSetting()).toBe('off');
    await db.settings.put({ key: 'nightMode', value: 'bogus' });
    expect(await getNightSetting()).toBe('auto');
  });
});
