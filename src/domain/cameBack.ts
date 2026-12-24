import { OUTCOMES, type Outcome } from './routing';

/**
 * "This came back" (PRD R18): notices, on the device, when a thought just sorted closely matches
 * one from an earlier entry. Plain word overlap: no AI, no server, nothing stored.
 *
 * Two thoughts match when, after normalising, they share at least MIN_SHARED content words and
 * the Jaccard similarity of their word sets (shared ÷ all distinct words) is at least MIN_JACCARD.
 */
export const MIN_SHARED = 3;
export const MIN_JACCARD = 0.5;

/** Common English words (and a few Hinglish ones) that say nothing about what a thought is about. */
const STOPWORDS: ReadonlySet<string> = new Set(
  (
    'a about above after again against all also am an and any are as at be because been before ' +
    'being below between both but by can could did do does doing done down during each even ' +
    'ever few for from further get gets getting got had has have having he her here hers herself ' +
    'him himself his how i if im in into is it its itself ive just keep keeps kind lot lots me ' +
    'might more most much must my myself no nor not now of off on once one only or other our ' +
    'ours ourselves out over own really same she should so some still such than that thats the ' +
    'their theirs them themselves then there these they thing things this those though through ' +
    'to too under until up very was we were what when where which while who whom why will with ' +
    'would you your yours yourself ' +
    // Contractions after apostrophes are removed.
    'dont doesnt didnt cant couldnt wont wouldnt isnt arent wasnt werent ill id youre theyre ' +
    // Hinglish function words.
    'hai hain ho ka ki ke ko se mein main bhi aur ya toh to tha thi'
  ).split(' '),
);

/**
 * Lower case, Latin accents removed (é → e), punctuation and apostrophes removed. Other scripts
 * keep their marks: Devanagari vowel signs are part of the word, not decoration.
 */
export function normaliseForMatching(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

/** The distinct words that carry meaning: normalised, without stopwords or single letters. */
export function contentWords(text: string): Set<string> {
  const words = normaliseForMatching(text)
    .split(' ')
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
  return new Set(words);
}

export interface Overlap {
  shared: number;
  jaccard: number;
}

export function overlap(a: ReadonlySet<string>, b: ReadonlySet<string>): Overlap {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  const union = a.size + b.size - shared;
  return { shared, jaccard: union === 0 ? 0 : shared / union };
}

export function isCloseMatch(a: string, b: string): boolean {
  const o = overlap(contentWords(a), contentWords(b));
  return o.shared >= MIN_SHARED && o.jaccard >= MIN_JACCARD;
}

export interface EarlierThought {
  text: string;
  outcome: Outcome;
  /** The entry (dump) it came from: matches within one entry don't count. */
  dumpId: number;
  /** When its entry was made; the latest match is what "last time" means. */
  createdAt: number;
}

export interface CameBack {
  earlierText: string;
  outcome: Outcome;
}

/**
 * The one earlier thought to mention, or null. Picks the just-sorted thought with the closest
 * match, then the most recent earlier thought that matches it (that is "last time").
 */
export function findCameBack(
  justSorted: readonly { text: string; dumpId: number }[],
  earlier: readonly EarlierThought[],
): CameBack | null {
  const candidates = earlier.map((e) => ({ ...e, words: contentWords(e.text) }));
  let best: { jaccard: number; match: EarlierThought } | null = null;
  for (const t of justSorted) {
    const words = contentWords(t.text);
    if (words.size < MIN_SHARED) continue;
    let closest = 0;
    let latest: EarlierThought | null = null;
    for (const e of candidates) {
      if (e.dumpId === t.dumpId) continue;
      const o = overlap(words, e.words);
      if (o.shared < MIN_SHARED || o.jaccard < MIN_JACCARD) continue;
      closest = Math.max(closest, o.jaccard);
      if (!latest || e.createdAt > latest.createdAt) latest = e;
    }
    if (latest && (!best || closest > best.jaccard)) best = { jaccard: closest, match: latest };
  }
  return best ? { earlierText: best.match.text, outcome: best.match.outcome } : null;
}

/** The first few words of the earlier thought, so the line stays one gentle sentence. */
export function shortText(text: string, words = 8): string {
  const all = text.trim().split(/\s+/).filter(Boolean);
  const start = all
    .slice(0, words)
    .join(' ')
    .replace(/[.,;:!?]+$/, '');
  return all.length > words ? `${start}…` : start;
}

/** "Something like “…” came up before. Last time you chose Plan." Never a count. */
export function describeCameBack(cameBack: CameBack): string {
  return `Something like “${shortText(cameBack.earlierText)}” came up before. Last time you chose ${OUTCOMES[cameBack.outcome].label}.`;
}
