import { describe, expect, it } from 'vitest';
import { db } from './db';
import { loadDraft, saveDraft } from './drafts';
import { DumpValidationError, getLighter, recordLighter, saveDump } from './dumps';
import { hasVoiceConsent, recordVoiceConsent, VOICE_NOTICE_VERSION } from './settings';
import { MAX_DUMP_LENGTH } from '../domain/dump';

describe('saveDump', () => {
  it('stores normalised text as unsorted and clears the draft', async () => {
    await saveDraft('draft text', false);
    const id = await saveDump('  my thoughts \r\n', 'typed', db, () => 1000);
    expect(await db.dumps.get(id)).toEqual({
      id,
      text: 'my thoughts',
      source: 'typed',
      status: 'unsorted',
      createdAt: 1000,
    });
    expect(await loadDraft()).toBeUndefined();
  });

  it('refuses empty text and stores nothing', async () => {
    await expect(saveDump('   ', 'typed')).rejects.toBeInstanceOf(DumpValidationError);
    expect(await db.dumps.count()).toBe(0);
  });

  it('keeps the draft if the save fails validation', async () => {
    await saveDraft('keep me', false);
    await expect(saveDump('x'.repeat(MAX_DUMP_LENGTH + 1), 'typed')).rejects.toMatchObject({
      reason: 'too-long',
    });
    expect((await loadDraft())?.text).toBe('keep me');
  });
});

describe('drafts', () => {
  it('saves, overwrites and clears the single current draft', async () => {
    await saveDraft('first', false, db, () => 1);
    await saveDraft('second', true, db, () => 2);
    expect(await loadDraft()).toEqual({
      id: 'current',
      text: 'second',
      usedVoice: true,
      updatedAt: 2,
    });
    await saveDraft('   ', false);
    expect(await loadDraft()).toBeUndefined();
  });

  it('caps draft length at the dump limit', async () => {
    await saveDraft('y'.repeat(MAX_DUMP_LENGTH + 50), false);
    expect((await loadDraft())?.text.length).toBe(MAX_DUMP_LENGTH);
  });
});

describe('voice consent', () => {
  it('is absent until recorded', async () => {
    expect(await hasVoiceConsent()).toBe(false);
    await recordVoiceConsent(db, () => 5);
    expect(await hasVoiceConsent()).toBe(true);
    expect(await db.settings.get('voiceConsent')).toEqual({
      key: 'voiceConsent',
      value: { version: VOICE_NOTICE_VERSION, acceptedAt: 5 },
    });
  });

  it('is not accepted for an older notice version or malformed data', async () => {
    await db.settings.put({ key: 'voiceConsent', value: { version: 0, acceptedAt: 1 } });
    expect(await hasVoiceConsent()).toBe(false);
    await db.settings.put({ key: 'voiceConsent', value: 'yes' });
    expect(await hasVoiceConsent()).toBe(false);
  });
});

describe('recordLighter', () => {
  it('stores the first answer only, and refuses unknown unloads (asked once, QA-2)', async () => {
    const id = await saveDump('A worry', 'typed');
    expect((await db.dumps.get(id))?.lighter).toBeUndefined();
    expect(await getLighter(id)).toBeNull();
    await recordLighter(id, true);
    expect((await db.dumps.get(id))?.lighter).toBe(true);
    await recordLighter(id, false);
    expect(await getLighter(id)).toBe(true);
    await expect(recordLighter(424242, true)).rejects.toThrow();
  });
});
