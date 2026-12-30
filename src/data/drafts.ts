import { MAX_DUMP_LENGTH } from '../domain/dump';
import { needsSafetyCheck } from '../domain/safety';
import { getLockStatus, openDraft, sealField } from './appLock';
import { db, type Draft, type MindspaceDB } from './db';

/**
 * Draft writes run one after another, never side by side. Otherwise a slow write that started
 * before "Put it down" could land after the save cleared the draft and bring the words back (UX-1).
 */
let queue: Promise<unknown> = Promise.resolve();

function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

/** Resolves once every draft write started so far has finished (or failed). */
export function settleDraftWrites(): Promise<void> {
  return queue.then(() => undefined);
}

/* ---------- Synchronous fallback for the moment the page closes (QA-3) ---------- */

/**
 * An IndexedDB write that starts as the page closes may never finish. So the last words are also
 * written synchronously to localStorage, and moved back into IndexedDB the next time the draft is
 * read. Only ever when the app lock is off: with the lock on, text must not be stored in clear.
 */
export const DRAFT_FALLBACK_KEY = 'mindspace.draft';

interface Fallback {
  text: string;
  usedVoice: boolean;
  updatedAt: number;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readFallback(): Fallback | null {
  try {
    const raw = storage()?.getItem(DRAFT_FALLBACK_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === 'object' &&
      value !== null &&
      'text' in value &&
      typeof value.text === 'string' &&
      'usedVoice' in value &&
      typeof value.usedVoice === 'boolean' &&
      'updatedAt' in value &&
      typeof value.updatedAt === 'number'
    ) {
      return { text: value.text, usedVoice: value.usedVoice, updatedAt: value.updatedAt };
    }
  } catch {
    // Unreadable: ignore it.
  }
  return null;
}

export function clearDraftFallback(): void {
  try {
    storage()?.removeItem(DRAFT_FALLBACK_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

/** Removes the fallback unless it holds words newer than `upTo`. */
function clearFallbackUpTo(upTo: number): void {
  const fallback = readFallback();
  if (fallback && fallback.updatedAt <= upTo) clearDraftFallback();
}

/**
 * Writes the draft synchronously, for `pagehide` and `visibilitychange`. Never with the app lock
 * on (or while its state is still unknown). Returns whether it wrote.
 */
export function saveDraftNow(text: string, usedVoice: boolean, now: () => number = Date.now) {
  if (getLockStatus() !== 'disabled') return false;
  try {
    const s = storage();
    if (!s) return false;
    if (text.trim().length === 0) s.removeItem(DRAFT_FALLBACK_KEY);
    else {
      const value: Fallback = { text: text.slice(0, MAX_DUMP_LENGTH), usedVoice, updatedAt: now() };
      s.setItem(DRAFT_FALLBACK_KEY, JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
}

/* ---------- The Unload draft ---------- */

export async function loadDraft(database: MindspaceDB = db): Promise<Draft | undefined> {
  await settleDraftWrites();
  const stored = await database.drafts.get('current');
  const fallback = readFallback();
  // Words written as the page closed are newer than what reached IndexedDB: keep those.
  if (fallback && (!stored || fallback.updatedAt > stored.updatedAt)) {
    await saveDraft(fallback.text, fallback.usedVoice, database, () => fallback.updatedAt).catch(
      () => undefined,
    );
    return { id: 'current', ...fallback };
  }
  if (fallback) clearDraftFallback();
  return stored ? openDraft(stored) : undefined;
}

export function saveDraft(
  text: string,
  usedVoice: boolean,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  return serial(async () => {
    const t = now();
    if (text.trim().length === 0) {
      await database.drafts.delete('current');
    } else {
      // A draft can never exceed what a dump may hold.
      const sealed = await sealField(database, 'drafts.text', text.slice(0, MAX_DUMP_LENGTH));
      await database.drafts.put({ id: 'current', text: sealed, usedVoice, updatedAt: t });
    }
    // IndexedDB now holds these words, so the page-close copy is no longer needed.
    clearFallbackUpTo(t);
  });
}

/** Clears the Unload draft for good: IndexedDB and the page-close copy. */
export function clearDraft(database: MindspaceDB = db): Promise<void> {
  clearDraftFallback();
  return serial(async () => {
    await database.drafts.delete('current');
    clearDraftFallback();
  });
}

/* ---------- Separate: the working cards (QA-4) ---------- */

/**
 * The cards on "Here's what you put down" are kept as the person edits them, so leaving for
 * Help now or History, or closing the app, loses no split, join or edit. One row, for one dump.
 * The text is sealed like the Unload draft, so the app lock covers it.
 */
export async function loadSeparateDraft(
  dumpId: number,
  database: MindspaceDB = db,
): Promise<string[] | null> {
  await settleDraftWrites();
  const row = await database.drafts.get('separate');
  if (!row) return null;
  try {
    const value: unknown = JSON.parse((await openDraft(row)).text);
    if (
      typeof value === 'object' &&
      value !== null &&
      'dumpId' in value &&
      value.dumpId === dumpId &&
      'texts' in value &&
      Array.isArray(value.texts) &&
      value.texts.length > 0 &&
      value.texts.every((t) => typeof t === 'string')
    ) {
      return value.texts;
    }
  } catch {
    // Unreadable or locked: start from the saved thoughts instead.
  }
  return null;
}

export function saveSeparateDraft(
  dumpId: number,
  texts: readonly string[],
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  return serial(async () => {
    const json = JSON.stringify({ dumpId, texts: texts.map((t) => t.slice(0, MAX_DUMP_LENGTH)) });
    const sealed = await sealField(database, 'drafts.text', json);
    await database.drafts.put({ id: 'separate', text: sealed, usedVoice: false, updatedAt: now() });
  });
}

export function clearSeparateDraft(dumpId: number, database: MindspaceDB = db): Promise<void> {
  return serial(async () => {
    const row = await database.drafts.get('separate');
    if (!row) return;
    try {
      const value: unknown = JSON.parse((await openDraft(row)).text);
      if (typeof value === 'object' && value !== null && 'dumpId' in value) {
        if (value.dumpId !== dumpId) return;
      }
    } catch {
      // Unreadable: clear it anyway.
    }
    await database.drafts.delete('separate');
  });
}

/**
 * Removes the working cards once their entry is gone (deleted in History) or sorted, so no text
 * outlives the entry it came from.
 */
export function pruneSeparateDraft(database: MindspaceDB = db): Promise<void> {
  return serial(async () => {
    const row = await database.drafts.get('separate');
    if (!row) return;
    let dumpId: unknown = null;
    try {
      const value: unknown = JSON.parse((await openDraft(row)).text);
      if (typeof value === 'object' && value !== null && 'dumpId' in value) dumpId = value.dumpId;
    } catch {
      // Locked or unreadable: leave it for now; it is sealed like every other draft.
      return;
    }
    const dump = typeof dumpId === 'number' ? await database.dumps.get(dumpId) : undefined;
    if (!dump || dump.status !== 'unsorted') await database.drafts.delete('separate');
  });
}

/* ---------- History: corrections being written (PRD R24) ---------- */

/**
 * Words being corrected in History, kept until they are saved or cancelled, so a tap on Help now or
 * the app lock closing in never loses them (H-08). One row for all of them, sealed like the others.
 * `thoughtId` is null for an entry that hasn't been separated.
 */
export interface EditDraft {
  dumpId: number;
  thoughtId: number | null;
  text: string;
}

const isEditDraft = (v: unknown): v is EditDraft =>
  typeof v === 'object' &&
  v !== null &&
  'dumpId' in v &&
  typeof v.dumpId === 'number' &&
  'thoughtId' in v &&
  (v.thoughtId === null || typeof v.thoughtId === 'number') &&
  'text' in v &&
  typeof v.text === 'string';

/** Throws while Mindspace is locked, so nothing is ever written over words it can't read. */
async function readEditDrafts(database: MindspaceDB): Promise<EditDraft[]> {
  const row = await database.drafts.get('edits');
  if (!row) return [];
  const value: unknown = JSON.parse((await openDraft(row)).text);
  return Array.isArray(value) ? value.filter(isEditDraft) : [];
}

async function writeEditDrafts(
  edits: readonly EditDraft[],
  database: MindspaceDB,
  now: () => number,
): Promise<void> {
  if (edits.length === 0) {
    await database.drafts.delete('edits');
    return;
  }
  const sealed = await sealField(database, 'drafts.text', JSON.stringify(edits));
  await database.drafts.put({ id: 'edits', text: sealed, usedVoice: false, updatedAt: now() });
}

export async function loadEditDrafts(database: MindspaceDB = db): Promise<EditDraft[]> {
  await settleDraftWrites();
  return readEditDrafts(database).catch(() => []);
}

export function saveEditDraft(
  edit: EditDraft,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  return serial(async () => {
    const others = (await readEditDrafts(database)).filter(
      (e) => e.dumpId !== edit.dumpId || e.thoughtId !== edit.thoughtId,
    );
    const text = edit.text.slice(0, MAX_DUMP_LENGTH);
    await writeEditDrafts([...others, { ...edit, text }], database, now);
  });
}

/** Saved, cancelled or deleted: one thought's, or every one of an entry (`thoughtId` left out). */
export function clearEditDrafts(
  dumpId: number,
  thoughtId?: number | null,
  database: MindspaceDB = db,
): Promise<void> {
  return serial(async () => {
    const edits = await readEditDrafts(database);
    const left = edits.filter(
      (e) => e.dumpId !== dumpId || (thoughtId !== undefined && e.thoughtId !== thoughtId),
    );
    if (left.length !== edits.length) await writeEditDrafts(left, database, Date.now);
  });
}

/** The entry's thoughts were saved again under new ids: each correction follows, or goes. */
export function moveEditDrafts(
  dumpId: number,
  ids: ReadonlyMap<number, number>,
  database: MindspaceDB = db,
): Promise<void> {
  return serial(async () => {
    const edits = await readEditDrafts(database);
    if (!edits.some((e) => e.dumpId === dumpId)) return;
    const left = edits.flatMap((e) => {
      if (e.dumpId !== dumpId) return [e];
      const to = e.thoughtId === null ? undefined : ids.get(e.thoughtId);
      return to === undefined ? [] : [{ ...e, thoughtId: to }];
    });
    await writeEditDrafts(left, database, Date.now);
  });
}

/* ---------- Words that will bring the safety question (H-29) ---------- */

/** The words in a draft, whichever box they are for. */
function wordsIn({ id, text }: Draft): string[] {
  if (id === 'current') return [text];
  const value: unknown = JSON.parse(text);
  if (Array.isArray(value)) return value.filter(isEditDraft).map((e) => e.text);
  const texts = typeof value === 'object' && value !== null && 'texts' in value ? value.texts : [];
  return Array.isArray(texts) ? texts.filter((t) => typeof t === 'string') : [];
}

/**
 * Whether something written but not put down or saved yet calls for the safety question. It is asked
 * when the person does so; until then nothing playful is offered beside it. While locked it finds
 * nothing, and nothing playful is on screen then either.
 */
export async function draftsNeedSafetyCheck(database: MindspaceDB = db): Promise<boolean> {
  // Read first, then decrypt: keeps a live query's tracking intact.
  const rows = await database.drafts.toArray();
  const words = await Promise.all(
    rows.map((row) =>
      openDraft(row)
        .then(wordsIn)
        .catch(() => []),
    ),
  );
  return words.flat().some(needsSafetyCheck);
}
