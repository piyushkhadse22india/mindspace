import { describe, expect, it } from 'vitest';
import { db } from './db';
import { loadSeparateDraft, saveSeparateDraft } from './drafts';
import { saveDump } from './dumps';
import { deleteDump } from './history';

describe('deleteDump and the Separate draft (no text outlives its entry)', () => {
  it('removes cards being edited for the deleted entry', async () => {
    const id = await saveDump('Rent is due. Exams soon.', 'typed');
    await saveSeparateDraft(id, ['Rent is due.', 'Exams soon.']);
    await deleteDump(id);
    expect(await db.drafts.get('separate')).toBeUndefined();
  });

  it('keeps cards being edited for a different entry', async () => {
    const keep = await saveDump('Keep me. Still here.', 'typed');
    const gone = await saveDump('Delete me.', 'typed');
    await saveSeparateDraft(keep, ['Keep me.', 'Still here.']);
    await deleteDump(gone);
    expect(await loadSeparateDraft(keep)).toEqual(['Keep me.', 'Still here.']);
  });
});
