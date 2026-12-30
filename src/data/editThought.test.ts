import { afterEach, describe, expect, it } from 'vitest';
import { isSealed, MIN_LOCK_ITERATIONS } from '../lib/appLockCrypto';
import { MAX_DUMP_LENGTH } from '../domain/dump';
import { enableAppLock, resetLockState } from './appLock';
import { exportBackup } from './backup';
import { decryptBackup } from '../lib/backupCrypto';
import { db } from './db';
import { loadEditDrafts, loadSeparateDraft, saveEditDraft, saveSeparateDraft } from './drafts';
import { saveDump } from './dumps';
import { deleteDump, deleteThought, editEntry, editThought, getHistory } from './history';
import { chooseOutcome, getThoughts, saveThoughts, skipStep } from './thoughts';

afterEach(() => {
  resetLockState('disabled');
});

async function entry(texts: string[]) {
  const dumpId = await saveDump(texts.join(' '), 'typed');
  await saveThoughts(dumpId, texts);
  const ids = (await getThoughts(dumpId)).map((t) => t.id ?? -1);
  return { dumpId, ids };
}
const at = (ids: number[], i: number) => ids[i] ?? -1;
const words = async () =>
  (await getHistory()).map((h) => [h.dump.text, ...h.thoughts.map((t) => t.text)]);

describe('editing one thought (PRD R24)', () => {
  it('changes its words everywhere, and keeps its way out and plan', async () => {
    const { dumpId, ids } = await entry(['Call Raj about it.', 'Rent is due.']);
    await chooseOutcome(at(ids, 0), 'plan', true);
    await db.thoughts.update(at(ids, 0), { plannedFor: 99, respondedAt: 5 });
    await editThought(at(ids, 0), '  Call Riya about it.\r\n');
    expect(await words()).toEqual([
      ['Call Riya about it.\nRent is due.', 'Call Riya about it.', 'Rent is due.'],
    ]);
    expect(await db.thoughts.get(at(ids, 0))).toMatchObject({ outcome: 'plan', plannedFor: 99 });
    expect((await db.dumps.get(dumpId))?.status).toBe('unsorted');
  });

  it('refuses words that are empty or too long, and changes nothing', async () => {
    const { ids } = await entry(['Keep this one.']);
    await expect(editThought(at(ids, 0), '  \n ')).rejects.toMatchObject({ reason: 'empty' });
    await expect(editThought(at(ids, 0), 'x'.repeat(MAX_DUMP_LENGTH + 1))).rejects.toMatchObject({
      reason: 'too-long',
    });
    expect(await words()).toEqual([['Keep this one.', 'Keep this one.']]);
  });

  it('drops cards left open for the entry on Separate: they hold the old words', async () => {
    const { dumpId, ids } = await entry(['Old words here.', 'Another one.']);
    await saveSeparateDraft(dumpId, ['Old words here.', 'Another one.']);
    await editThought(at(ids, 0), 'New words here.');
    expect(await loadSeparateDraft(dumpId)).toBeNull();
  });

  it('writes nothing when another tab changed the entry meanwhile', async () => {
    const { ids } = await entry(['First thought.', 'Second thought.']);
    const editing = editThought(at(ids, 0), 'Changed here.');
    await db.thoughts.update(at(ids, 1), { text: 'Changed there.', updatedAt: 1 });
    await editing.then(
      // Whichever came first, the entry's own words always match its thoughts.
      () => undefined,
      (e: unknown) => {
        expect(e).toMatchObject({ name: 'EntryChangedError' });
      },
    );
    const [[entryText, ...thoughts] = []] = await words();
    if (thoughts[0] === 'Changed here.') expect(entryText).toContain('Changed here.');
    else expect(thoughts).toEqual(['First thought.', 'Changed there.']);
  });

  it('keeps an entry’s own words within what an entry can hold', async () => {
    const { ids } = await entry(['a', 'b']);
    await editThought(at(ids, 0), `${'x'.repeat(MAX_DUMP_LENGTH - 1)}y`);
    await editThought(at(ids, 1), '😀');
    const [[entryText = ''] = []] = await words();
    expect(entryText.length).toBeLessThanOrEqual(MAX_DUMP_LENGTH);
    // Never cut through a character.
    expect(entryText).not.toMatch(/[\uD800-\uDBFF]$/);
  });

  it('stores the new words sealed while the app lock is on', async () => {
    const { dumpId, ids } = await entry(['Secret one.', 'Secret two.']);
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    await editThought(at(ids, 0), 'New secret.');
    await deleteThought(at(ids, 1));
    expect(isSealed((await db.thoughts.get(at(ids, 0)))?.text ?? '')).toBe(true);
    expect(isSealed((await db.dumps.get(dumpId))?.text ?? '')).toBe(true);
    expect(await words()).toEqual([['New secret.', 'New secret.']]);
  });
});

describe('deleting one thought (PRD R24)', () => {
  it('leaves no trace of it: not in the entry’s own words, and not in a backup', async () => {
    const { ids } = await entry(['Something private.', 'Rent is due.']);
    await deleteThought(at(ids, 0));
    expect(await words()).toEqual([['Rent is due.', 'Rent is due.']]);
    const backup = await decryptBackup(
      (await exportBackup('long enough pass', db, Date.now, 100_000)).file,
      'long enough pass',
    );
    expect(backup).not.toContain('private');
  });

  it('marks the entry sorted when only sorted thoughts are left', async () => {
    const { dumpId, ids } = await entry(['Sorted one.', 'Waiting one.']);
    await chooseOutcome(at(ids, 0), 'act', true);
    await skipStep(at(ids, 0));
    await deleteThought(at(ids, 1));
    expect((await db.dumps.get(dumpId))?.status).toBe('sorted');
  });

  it('keeps it unsorted while one is still waiting', async () => {
    const { dumpId, ids } = await entry(['Waiting one.', 'Waiting two.']);
    await deleteThought(at(ids, 1));
    expect((await db.dumps.get(dumpId))?.status).toBe('unsorted');
  });

  it('takes the entry with it when it was the last one', async () => {
    const { ids } = await entry(['Only one.']);
    await deleteThought(at(ids, 0));
    expect(await db.dumps.count()).toBe(0);
    await expect(deleteThought(at(ids, 0))).rejects.toThrow('No thought');
  });
});

describe('editing an entry that isn’t separated yet (PRD R24)', () => {
  it('changes its words, and refuses once it has thoughts of its own', async () => {
    const dumpId = await saveDump('First words', 'typed');
    await editEntry(dumpId, 'Better words');
    expect((await db.dumps.get(dumpId))?.text).toBe('Better words');
    await saveThoughts(dumpId, ['Better words']);
    await expect(editEntry(dumpId, 'Late words')).rejects.toMatchObject({
      name: 'EntryChangedError',
    });
    await expect(editEntry(999, 'Nobody')).rejects.toThrow('No dump');
  });
});

describe('a correction being written (H-08)', () => {
  it('is kept sealed while the app lock is on, one for each thought', async () => {
    const { dumpId, ids } = await entry(['Secret one.', 'Secret two.']);
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    await saveEditDraft({ dumpId, thoughtId: at(ids, 0), text: 'Half' });
    await saveEditDraft({ dumpId, thoughtId: at(ids, 1), text: 'Other' });
    await saveEditDraft({ dumpId, thoughtId: at(ids, 0), text: 'Half a word' });
    expect(isSealed((await db.drafts.get('edits'))?.text ?? '')).toBe(true);
    expect((await loadEditDrafts()).map((e) => e.text)).toEqual(['Other', 'Half a word']);
  });

  it('goes with its thought or its entry: no words outlive them', async () => {
    const a = await entry(['One.', 'Two.']);
    const b = await entry(['Three.', 'Four.']);
    for (const { dumpId, ids } of [a, b]) {
      for (const thoughtId of ids) await saveEditDraft({ dumpId, thoughtId, text: 'Half' });
    }
    await deleteThought(at(a.ids, 0));
    await editThought(at(b.ids, 0), 'Three, corrected.');
    expect((await loadEditDrafts()).map((e) => e.thoughtId)).toEqual([a.ids[1], b.ids[1]]);
    await deleteDump(a.dumpId);
    await deleteDump(b.dumpId);
    expect(await db.drafts.get('edits')).toBeUndefined();
  });

  it('follows its thought when the entry is separated again, and goes with changed words', async () => {
    const { dumpId, ids } = await entry(['One.', 'Two.']);
    await saveEditDraft({ dumpId, thoughtId: at(ids, 0), text: 'Half of one' });
    await saveEditDraft({ dumpId, thoughtId: at(ids, 1), text: 'Half of two' });
    await saveThoughts(dumpId, ['Two.', 'One, changed.']);
    const [two] = await getThoughts(dumpId);
    expect(await loadEditDrafts()).toEqual([{ dumpId, thoughtId: two?.id, text: 'Half of two' }]);

    const whole = await saveDump('Three. Four.', 'typed');
    await saveEditDraft({ dumpId: whole, thoughtId: null, text: 'Half' });
    await saveThoughts(whole, ['Three.', 'Four.']);
    expect((await loadEditDrafts()).filter((e) => e.dumpId === whole)).toEqual([]);
  });
});
