import { normaliseDumpText } from './dump';

export const MAX_THOUGHTS = 12;
/** Unpunctuated stretches longer than this are probably several thoughts run together. */
const LONG_STRETCH_WORDS = 20;
/** Each side of a split must keep at least this many words, so we never strand a fragment. */
const MIN_SPLIT_WORDS = 3;
const FRAGMENT_WORDS = 2;

/**
 * Phrases that often start a new worry in spoken, unpunctuated text.
 * `keep` is what remains at the start of the new thought ('' drops the phrase).
 */
const JOINERS: readonly { phrase: string; keep: string }[] = [
  { phrase: 'and on top of that', keep: '' },
  { phrase: 'on top of that', keep: '' },
  { phrase: 'and another thing', keep: '' },
  { phrase: 'another thing is', keep: '' },
  { phrase: 'another thing', keep: '' },
  { phrase: "and then there's", keep: "there's" },
  { phrase: 'and then there is', keep: 'there is' },
  { phrase: 'and what if', keep: 'what if' },
  { phrase: 'what if', keep: 'what if' },
  { phrase: 'and also', keep: '' },
  { phrase: 'but also', keep: '' },
  { phrase: 'plus', keep: '' },
];

/** Abbreviations whose full stop doesn't end a sentence. */
const ABBREVIATION = /\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e|approx|no)\.$/i;

const words = (s: string) => s.split(/\s+/).filter(Boolean);

function capitalise(s: string): string {
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
}

/** Dictation often leaves the English pronoun "i" in lower case. */
function fixPronounI(s: string): string {
  return s.replace(/(^|\s)i(?=\s|['’]|$)/g, '$1I');
}

function splitSentences(line: string): string[] {
  const raw = line.split(/(?<=[.!?…])\s+/);
  const out: string[] = [];
  for (const part of raw) {
    const prev = out.at(-1);
    if (prev !== undefined && ABBREVIATION.test(prev)) out[out.length - 1] = `${prev} ${part}`;
    else out.push(part);
  }
  return out;
}

function splitLongStretch(text: string): string[] {
  const w = words(text);
  if (w.length <= LONG_STRETCH_WORDS) return [text];
  const lower = w.map((x) => x.toLowerCase().replace(/[,;:]$/, ''));

  // Find the earliest joiner that leaves enough words on both sides.
  for (let i = MIN_SPLIT_WORDS; i < w.length; i++) {
    for (const { phrase, keep } of JOINERS) {
      const p = phrase.split(' ');
      if (lower.slice(i, i + p.length).join(' ') !== p.join(' ')) continue;
      const rest = [...words(keep), ...w.slice(i + p.length)];
      if (rest.length < MIN_SPLIT_WORDS) continue;
      const left = w
        .slice(0, i)
        .join(' ')
        .replace(/[,;:]$/, '');
      return [left, ...splitLongStretch(rest.join(' '))];
    }
  }
  return [text];
}

const dedupeKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Splits a dump into separate thoughts with transparent rules (ADR 0007).
 * The person can always edit, join or split the result.
 */
export function splitIntoThoughts(text: string): string[] {
  const clean = normaliseDumpText(text);
  if (!clean) return [];

  const parts = clean
    .split(/\n+/)
    .flatMap(splitSentences)
    .flatMap(splitLongStretch)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // Join tiny fragments ("Ugh.", "Also money.") onto the thought before them.
  const joined: string[] = [];
  for (const part of parts) {
    const prev = joined.at(-1);
    if (prev !== undefined && words(part).length <= FRAGMENT_WORDS) {
      joined[joined.length - 1] = `${prev} ${part}`;
    } else if (prev !== undefined && words(prev).length <= FRAGMENT_WORDS) {
      joined[joined.length - 1] = `${prev} ${part}`;
    } else {
      joined.push(part);
    }
  }

  const seen = new Set<string>();
  const unique = joined.filter((t) => {
    const key = dedupeKey(t);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const capped =
    unique.length > MAX_THOUGHTS
      ? [...unique.slice(0, MAX_THOUGHTS - 1), unique.slice(MAX_THOUGHTS - 1).join(' ')]
      : unique;

  return capped.map((t) => capitalise(fixPronounI(t)));
}

/**
 * A cursor inside a word stands for the start of that word: a split never cuts one in two (QA-9).
 * Inside the first word it stands for the end of it. Text without any spaces is left as it is.
 */
function wordEdge(text: string, position: number): number {
  const inside = /\S$/.test(text.slice(0, position)) && /^\S/.test(text.slice(position));
  if (!inside) return position;
  const start = text.slice(0, position).search(/\S+$/);
  if (text.slice(0, start).trim()) return start;
  const rest = text.slice(position).search(/\s/);
  return rest === -1 ? position : position + rest;
}

/** Splits one thought in two at a caret position; returns null if either side would be empty. */
export function splitAt(text: string, position: number): [string, string] | null {
  const edge = wordEdge(text, position);
  const left = text.slice(0, edge).trim();
  const right = text.slice(edge).trim();
  if (!left || !right) return null;
  return [left, capitalise(right)];
}

export function joinThoughts(first: string, second: string): string {
  const a = first.trim();
  const b = second.trim();
  if (!a) return b;
  if (!b) return a;
  return `${a} ${b}`;
}
