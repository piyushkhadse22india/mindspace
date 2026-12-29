import { describe, expect, it } from 'vitest';
import { db } from './db';
import { saveDump } from './dumps';
import { getOpenSteps, markStepDone, MOST_OPEN_STEPS } from './openSteps';
import { saveKindWords, saveResponse } from './responses';
import { chooseOutcome, getThoughts, saveThoughts } from './thoughts';

async function entry(texts: string[]) {
  const dumpId = await saveDump(texts.join('. '), 'typed');
  await saveThoughts(dumpId, texts);
  const ids = (await getThoughts(dumpId)).map((t) => t.id ?? 0);
  return { dumpId, ids };
}

async function act(id: number, step: string, stepDone = false) {
  await chooseOutcome(id, 'act', true);
  await saveResponse(id, { kind: 'act', step, stepDone });
}

describe('getOpenSteps', () => {
  it('finds the small steps not done yet, in order, and nothing else', async () => {
    const { dumpId, ids } = await entry(['Tax', 'Rent', 'Party', 'Test']);
    const [tax = 0, rent = 0, party = 0, test = 0] = ids;
    await act(rent, 'Text the landlord');
    await act(tax, 'Open the form');
    await act(test, 'Pack my bag', true);
    await chooseOutcome(party, 'release', true);
    await saveKindWords(party, 'It was one evening');
    expect(await getOpenSteps(dumpId)).toEqual([
      { thoughtId: tax, words: 'Open the form' },
      { thoughtId: rent, words: 'Text the landlord' },
    ]);
  });

  it('never makes a long list of them', async () => {
    const { dumpId, ids } = await entry(['One', 'Two', 'Three', 'Four']);
    for (const id of ids) await act(id, `Step ${String(id)}`);
    expect(await getOpenSteps(dumpId)).toHaveLength(MOST_OPEN_STEPS);
  });

  it('quotes nothing from an entry that calls for the safety question', async () => {
    const { dumpId, ids } = await entry(['Tax', 'I want to die']);
    await act(ids[0] ?? 0, 'Open the form');
    expect(await getOpenSteps(dumpId)).toEqual([]);
    expect(await getOpenSteps(999)).toEqual([]);
  });
});

describe('markStepDone', () => {
  it('ticks a step and takes the tick back', async () => {
    const { ids } = await entry(['Tax']);
    const id = ids[0] ?? 0;
    await act(id, 'Open the form');
    await markStepDone(id, true, db, () => 7);
    expect(await db.thoughts.get(id)).toMatchObject({ stepDone: true, updatedAt: 7 });
    await markStepDone(id, false);
    expect((await db.thoughts.get(id))?.stepDone).toBe(false);
  });

  it('refuses a thought with no small step', async () => {
    const { ids } = await entry(['Party']);
    await chooseOutcome(ids[0] ?? 0, 'release', true);
    await expect(markStepDone(ids[0] ?? 0, true)).rejects.toThrow(/No step to change/);
  });
});
