import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from './appLock';
import { db } from './db';
import {
  clearSeparateDraft,
  DRAFT_FALLBACK_KEY,
  draftsNeedSafetyCheck,
  loadDraft,
  loadSeparateDraft,
  pruneSeparateDraft,
  saveDraft,
  saveDraftNow,
  saveEditDraft,
  saveSeparateDraft,
} from './drafts';
import { saveDump } from './dumps';
import { saveThoughts } from './thoughts';

beforeEach(() => {
  resetLockState('disabled');
  localStorage.clear();
});
afterEach(() => {
  localStorage.clear();
});

describe('draft writes never outlive the save (UX-1)', () => {
  it('a draft write already on its way cannot bring the words back after Put it down', async () => {
    // Make the draft write slow, as sealing and IndexedDB can be on a busy phone.
    const put = db.drafts.put.bind(db.drafts);
    const slowPut = async (...args: Parameters<typeof put>) => {
      await new Promise((r) => setTimeout(r, 30));
      return put(...args);
    };
    vi.spyOn(db.drafts, 'put').mockImplementation(slowPut as unknown as typeof put);
    const pending = saveDraft('words already saved', false);
    await saveDump('words already saved', 'typed');
    await pending;
    expect(await db.drafts.get('current')).toBeUndefined();
    expect(await loadDraft()).toBeUndefined();
  });
});

describe('the page-close copy (QA-3)', () => {
  it('is written synchronously and restored, newest words first', async () => {
    await saveDraft('older words', false, db, () => 1_000);
    expect(saveDraftNow('older words and the last few', true, () => 2_000)).toBe(true);
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toContain('the last few');

    const draft = await loadDraft();
    expect(draft).toMatchObject({ text: 'older words and the last few', usedVoice: true });
    // Moved into IndexedDB and gone from localStorage.
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();
    expect((await db.drafts.get('current'))?.text).toBe('older words and the last few');
  });

  it('never stores text in clear while the app lock is on or unknown', () => {
    resetLockState('unlocked');
    expect(saveDraftNow('private', false)).toBe(false);
    resetLockState('unknown');
    expect(saveDraftNow('private', false)).toBe(false);
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();
  });

  it('is cleared when the words reach IndexedDB, when emptied, and when the dump is saved', async () => {
    saveDraftNow('typed', false, () => 1);
    await saveDraft('typed', false, db, () => 2);
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();

    saveDraftNow('typed', false);
    saveDraftNow('   ', false);
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();

    saveDraftNow('about to be put down', false);
    await saveDump('about to be put down', 'typed');
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();
    expect(await loadDraft()).toBeUndefined();
  });

  it('keeps a newer page-close copy when an older write finishes after it', async () => {
    saveDraftNow('newest', false, () => 5_000);
    await saveDraft('older', false, db, () => 4_000);
    expect((await loadDraft())?.text).toBe('newest');
  });

  it('ignores an unreadable copy', async () => {
    localStorage.setItem(DRAFT_FALLBACK_KEY, '{nope');
    expect(await loadDraft()).toBeUndefined();
  });
});

describe('Separate working cards (QA-4)', () => {
  it('are kept per entry and cleared once saved', async () => {
    const dumpId = await saveDump('One. Two.', 'typed');
    expect(await loadSeparateDraft(dumpId)).toBeNull();
    await saveSeparateDraft(dumpId, ['One edited', 'Two']);
    expect(await loadSeparateDraft(dumpId)).toEqual(['One edited', 'Two']);
    expect(await loadSeparateDraft(dumpId + 1)).toBeNull();

    await clearSeparateDraft(dumpId + 1);
    expect(await loadSeparateDraft(dumpId)).not.toBeNull();
    await clearSeparateDraft(dumpId);
    expect(await loadSeparateDraft(dumpId)).toBeNull();
  });

  it('are removed once their entry is deleted or sorted', async () => {
    const dumpId = await saveDump('One. Two.', 'typed');
    await saveSeparateDraft(dumpId, ['One', 'Two']);
    await pruneSeparateDraft();
    expect(await loadSeparateDraft(dumpId)).toEqual(['One', 'Two']);

    await saveThoughts(dumpId, ['One', 'Two']);
    await db.dumps.update(dumpId, { status: 'sorted' });
    await pruneSeparateDraft();
    expect(await db.drafts.get('separate')).toBeUndefined();

    const gone = await saveDump('Deleted.', 'typed');
    await saveSeparateDraft(gone, ['Deleted.']);
    await db.dumps.delete(gone);
    await pruneSeparateDraft();
    expect(await db.drafts.get('separate')).toBeUndefined();
  });
});

describe('words that will bring the safety question (H-29)', () => {
  const heavy = 'I want to die';

  it('are found in whichever box they wait', async () => {
    expect(await draftsNeedSafetyCheck()).toBe(false);
    await saveDraft('Rent is due', false);
    expect(await draftsNeedSafetyCheck()).toBe(false);
    await saveDraft(heavy, false);
    expect(await draftsNeedSafetyCheck()).toBe(true);
    await db.drafts.clear();

    const dumpId = await saveDump('bad day', 'typed');
    await saveSeparateDraft(dumpId, ['bad day', heavy]);
    expect(await draftsNeedSafetyCheck()).toBe(true);
    await db.drafts.clear();

    await saveEditDraft({ dumpId, thoughtId: null, text: heavy });
    expect(await draftsNeedSafetyCheck()).toBe(true);
  });

  it('are still found beside a draft that can’t be read', async () => {
    await db.drafts.put({ id: 'separate', text: 'not json', usedVoice: false, updatedAt: 1 });
    expect(await draftsNeedSafetyCheck()).toBe(false);
    await saveDraft(heavy, false);
    expect(await draftsNeedSafetyCheck()).toBe(true);
  });
});
