import { isObject } from './fields';

/**
 * The safety question, once it has come up, outlives a reload (H-10, H-28, H-30). Phones reload a
 * page left in the background, and somebody who has just been asked may well switch to another app.
 *
 * Kept in this tab's session storage only, which the browser drops when the tab or the app is
 * closed: which entry it was about, never any words, and never an answer. From then on only that it
 * came up stays, so the start keeps quiet, as it does without a reload.
 */
const KEY = 'mindspace.question';

export interface OpenQuestion {
  dumpId: number;
  night: boolean;
  resume?: { separated: boolean };
  closing?: true;
  fromHistory?: true;
}

export interface QuestionState {
  /** It came up since Mindspace was opened in this tab. */
  cameUp: boolean;
  /** And it still waits for an answer. */
  open: OpenQuestion | null;
}

/** Everything was erased: that it came up isn't written down again, only a new question is. */
let erased = false;

const NOTHING: QuestionState = { cameUp: false, open: null };

function toOpen(value: unknown): OpenQuestion | null {
  if (!isObject(value) || !Number.isSafeInteger(value.dumpId)) return null;
  const { resume } = value;
  return {
    dumpId: value.dumpId as number,
    night: value.night === true,
    ...(isObject(resume) ? { resume: { separated: resume.separated === true } } : {}),
    ...(value.closing === true ? { closing: true } : {}),
    ...(value.fromHistory === true ? { fromHistory: true } : {}),
  };
}

export function readQuestion(): QuestionState {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === null) return NOTHING;
    const value: unknown = JSON.parse(raw);
    return { cameUp: true, open: isObject(value) ? toOpen(value.open) : null };
  } catch {
    // Storage is blocked, or holds something else: as if Mindspace had just been opened.
    return NOTHING;
  }
}

export function keepQuestion(open: OpenQuestion | null): void {
  if (open === null && erased) return;
  erased = false;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ open }));
  } catch {
    // Remembered until the page is reloaded, as before.
  }
}

/** For Delete everything. The page itself stays quiet until it is closed. */
export function forgetQuestion(): void {
  erased = true;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
