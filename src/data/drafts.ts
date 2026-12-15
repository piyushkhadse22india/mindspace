import { MAX_DUMP_LENGTH } from '../domain/dump';
import { db, type Draft, type MindspaceDB } from './db';

export async function loadDraft(database: MindspaceDB = db): Promise<Draft | undefined> {
  return database.drafts.get('current');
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
  await database.drafts.put({
    id: 'current',
    // A draft can never exceed what a dump may hold.
    text: text.slice(0, MAX_DUMP_LENGTH),
    usedVoice,
    updatedAt: now(),
  });
}
