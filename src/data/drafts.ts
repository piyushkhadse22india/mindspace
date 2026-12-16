import { MAX_DUMP_LENGTH } from '../domain/dump';
import { openDraft, sealField } from './appLock';
import { db, type Draft, type MindspaceDB } from './db';

export async function loadDraft(database: MindspaceDB = db): Promise<Draft | undefined> {
  const draft = await database.drafts.get('current');
  return draft ? openDraft(draft) : undefined;
}

export async function saveDraft(
  text: string,
  usedVoice: boolean,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  if (text.trim().length === 0) {
    await database.drafts.delete('current');
    return;
  }
  // A draft can never exceed what a dump may hold.
  const sealed = await sealField(database, 'drafts.text', text.slice(0, MAX_DUMP_LENGTH));
  await database.drafts.put({
    id: 'current',
    text: sealed,
    usedVoice,
    updatedAt: now(),
  });
}
