/**
 * A dump is everything a person puts down in one unload session.
 * Week 2 splits a dump into thought cards; until then it stays 'unsorted'.
 */
export type DumpSource = 'typed' | 'voice' | 'mixed';
export type DumpStatus = 'unsorted' | 'sorted';

export interface Dump {
  id?: number;
  text: string;
  source: DumpSource;
  status: DumpStatus;
  createdAt: number;
  /** Answer to "Lighter than before?" after sorting (PRD HEART happiness). Absent until asked. */
  lighter?: boolean | null;
}

/** Long enough for ~20 minutes of speech; caps storage abuse and UI slowdowns. */
export const MAX_DUMP_LENGTH = 20_000;

// C0/C1 control characters except tab (\t) and newline (\n).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

/** Normalises user text before it is stored: line endings, control characters, outer whitespace. */
export function normaliseDumpText(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '').trim();
}

export type DumpValidation =
  { ok: true; text: string } | { ok: false; reason: 'empty' | 'too-long' };

export function validateDumpText(raw: string): DumpValidation {
  const text = normaliseDumpText(raw);
  if (text.length === 0) return { ok: false, reason: 'empty' };
  if (text.length > MAX_DUMP_LENGTH) return { ok: false, reason: 'too-long' };
  return { ok: true, text };
}

/** An entry's words, from its thoughts. Cut to what an entry can hold, never through a character. */
export function entryWords(texts: readonly string[]): string {
  const joined = texts.join('\n');
  if (joined.length <= MAX_DUMP_LENGTH) return joined;
  return normaliseDumpText(joined.slice(0, MAX_DUMP_LENGTH).replace(/[\uD800-\uDBFF]$/, ''));
}
