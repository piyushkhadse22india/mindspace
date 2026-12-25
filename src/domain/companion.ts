/**
 * Name your companion (roadmap F5). An optional name, used only in greetings on Welcome and
 * Unload: never on Help now, the safety check, the lock screen or anything about a crisis.
 */
export const MAX_COMPANION_NAME_LENGTH = 20;

/**
 * Letters (with their marks, so any script works), with single spaces or hyphens between them.
 * The invisible joiners U+200C and U+200D are allowed between letters: Persian and Sinhala
 * spellings, among others, need them.
 */
const NAME_PATTERN = /^[\p{L}\p{M}]+(?:[ \-\u200C\u200D][\p{L}\p{M}]+)*$/u;

export type CompanionNameValidation =
  { ok: true; name: string } | { ok: false; reason: 'empty' | 'too-long' | 'characters' };

/** Tidies a typed name: outer spaces trimmed, inner runs of spaces made single. */
export function tidyCompanionName(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ');
}

function graphemes(text: string): number {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text))
    .length;
}

export function validateCompanionName(raw: string): CompanionNameValidation {
  const name = tidyCompanionName(raw);
  if (name.length === 0) return { ok: false, reason: 'empty' };
  // Counted in characters as people see them (graphemes), not UTF-16 units.
  if (graphemes(name) > MAX_COMPANION_NAME_LENGTH) return { ok: false, reason: 'too-long' };
  if (!NAME_PATTERN.test(name)) return { ok: false, reason: 'characters' };
  return { ok: true, name };
}

export function isCompanionName(value: unknown): value is string {
  return typeof value === 'string' && validateCompanionName(value).ok;
}

/** Unload's greeting line, said before "What's on your mind?". */
export function unloadGreeting(name: string | null, night: boolean): string | null {
  if (!name) return null;
  return night ? `${name}’s here.` : `Hey, it’s ${name}.`;
}

/** Welcome's greeting line, said before "Put down what's on your mind." */
export function welcomeGreeting(name: string | null): string | null {
  return name ? `Hi, I’m ${name}.` : null;
}
