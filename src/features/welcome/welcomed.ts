import { db, type MindspaceDB } from '../../data/db';

const KEY = 'welcomed';

/**
 * True once the person has seen the welcome screen. Anyone who already has unloads
 * (from before the welcome screen existed) counts as welcomed, so it never interrupts them.
 */
export async function hasBeenWelcomed(database: MindspaceDB = db): Promise<boolean> {
  const row = await database.settings.get(KEY);
  if (row?.value === true) return true;
  return (await database.dumps.count()) > 0;
}

export async function markWelcomed(database: MindspaceDB = db): Promise<void> {
  await database.settings.put({ key: KEY, value: true });
}
