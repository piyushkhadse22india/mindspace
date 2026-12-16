import { describe, expect, it } from 'vitest';
import { db } from './db';
import { saveDraft } from './drafts';
import { saveDump } from './dumps';
import { changeOutcome, deleteDump, deleteEverything, getComingUp, getHistory } from './history';
import { saveResponse } from './responses';
import { getNightSetting, recordVoiceConsent, setNightSetting } from './settings';
import { getThoughts, saveThoughts } from './thoughts';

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
    expect((await getComingUp(now)).map((t) => t.text)).toEqual(['Plan B here', 'Plan A here']);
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
    await deleteEverything();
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
