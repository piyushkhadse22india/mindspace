import { OUTCOMES, type Outcome } from './routing';

/**
 * "This came back" (PRD R18): notices, on the device, when a thought just sorted closely matches
 * one from an earlier entry. Plain word overlap: no AI, no server, nothing stored.
 *
 * Two thoughts match when their words are the same, or when enough content words are shared:
 * three with a Jaccard similarity (shared ÷ all distinct words) of at least 0.5, or two with at
 * least 0.6 for short thoughts. Word endings are ignored ("fail", "failing"). "I think Priya likes me" and "I don't think Priya likes me" never match: a wrong
 * match reads as not having listened, so when in doubt there is no line.
 */
const LEVELS: readonly { shared: number; jaccard: number }[] = [
  { shared: 3, jaccard: 0.5 },
  { shared: 2, jaccard: 0.6 },
];

/** Common English, Hinglish and Hindi words that say nothing about what a thought is about. */
const STOPWORD_LIST =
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
  // Words nearly every worry has: sharing them says nothing.
  'feel feels feeling felt like need needs want wants think thinking know today tomorrow ' +
  'tonight yesterday always never maybe going gonna go went gone come came make made say said ' +
  'tell told send sent call called ask asked talk talked got give gave take took buy scared ' +
  'worried worry anxious afraid really again ' +
  // Hinglish.
  'hai hain ho hu hun hoon ka ki ke ko se mein main bhi aur ya toh to tha thi the par pe ek ' +
  'mujhe mera meri mere hum tum kya kyu kyun kaise kab bahut bohot kuch koi nahi nahin nhi mat ' +
  'aaj kal abhi aa lag raha rahi rahe kar karna karo gaya gayi jo yeh ye woh wo ' +
  // Hindi.
  'है हैं हूँ हूं हो था थी थे का की के को से में मैं पर और या तो भी एक मुझे मेरा मेरी मेरे हम तुम ' +
  'क्या क्यों कैसे कब बहुत कुछ कोई नहीं मत आज कल अभी आ लग रहा रही रहे कर गया गयी गई जो यह ये वह वो ने';

/** Words that turn a sentence around. */
const NEGATIONS =
  'no not never nor nobody nothing none without dont doesnt didnt cant cannot couldnt wont ' +
  'wouldnt isnt arent wasnt werent hasnt havent shouldnt nahi nahin nhi mat नहीं मत';

const wordSet = (list: string): ReadonlySet<string> =>
  new Set(list.split(' ').map(normaliseForMatching));
const STOPWORDS = wordSet(STOPWORD_LIST);
const NEGATION_WORDS = wordSet(NEGATIONS);

/** Links are dropped before comparing: two different videos share "https", "www" and "com". */
const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;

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

/** A light trim of English endings, so "exam", "exams" and "fail", "failed", "failing" agree. */
function stem(word: string): string {
  if (!/^[a-z]{4,}$/.test(word)) return word;
  const base = word
    .replace(/(?:ies|ied)$/, 'y')
    .replace(/(?<=[a-z]{3})(?:ing|ed)$/, '')
    .replace(/(?<=(?:s|x|z|ch|sh))es$/, '')
    .replace(/(?<=[^siu])s$/, '');
  const single = base === word ? base : base.replace(/([bdgmnprt])\1$/, '$1');
  return single.length > 4 ? single.replace(/e$/, '') : single;
}

/** The distinct words that carry meaning: no stopwords or single letters, endings trimmed. */
export function contentWords(text: string): Set<string> {
  const words = normaliseForMatching(text.replace(LINK, ' '))
    .split(' ')
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
  return new Set(words.map(stem));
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

/** A thought made ready to compare, so each text is read once. */
interface Prepared {
  /** The whole text, normalised, for spotting the same words again. */
  plain: string;
  words: ReadonlySet<string>;
  negated: boolean;
}

function prepare(text: string): Prepared {
  const plain = normaliseForMatching(text.replace(LINK, ' '));
  return {
    plain,
    words: contentWords(text),
    negated: plain.split(' ').some((w) => NEGATION_WORDS.has(w)),
  };
}

/** How close two thoughts are, up to 1, or 0 when they don't match. */
function closeness(a: Prepared, b: Prepared): number {
  // The same words again always count, however short ("I hate my job"), but not one lone word.
  if (a.plain === b.plain && a.plain.includes(' ')) return 1;
  if (a.negated !== b.negated) return 0;
  const o = overlap(a.words, b.words);
  return LEVELS.some((l) => o.shared >= l.shared && o.jaccard >= l.jaccard) ? o.jaccard : 0;
}

export function isCloseMatch(a: string, b: string): boolean {
  return closeness(prepare(a), prepare(b)) > 0;
}

export interface EarlierThought {
  text: string;
  outcome: Outcome;
  /** The entry (dump) it came from: matches within one entry don't count. */
  dumpId: number;
  /** When its entry was made; the latest match is what "last time" means. */
  createdAt: number;
  /** Whether the person said they felt lighter after sorting that entry. */
  lighter: boolean;
}

export interface CameBack {
  outcome: Outcome;
}

/**
 * The way out to remind someone of, or null. Picks the just-sorted thought with the closest match,
 * then the most recent earlier thought that matches it (that is "last time"). Only when last time
 * ended lighter: "it came back" on its own reads as "that didn't work" (UX2-5).
 */
export function findCameBack(
  justSorted: readonly { text: string; dumpId: number }[],
  earlier: readonly EarlierThought[],
): CameBack | null {
  const candidates = earlier.map((e) => ({ ...e, prepared: prepare(e.text) }));
  let best: { jaccard: number; match: EarlierThought } | null = null;
  for (const t of justSorted) {
    const prepared = prepare(t.text);
    let closest = 0;
    let latest: EarlierThought | null = null;
    for (const e of candidates) {
      if (e.dumpId === t.dumpId) continue;
      const close = closeness(prepared, e.prepared);
      if (close === 0) continue;
      closest = Math.max(closest, close);
      if (!latest || e.createdAt > latest.createdAt) latest = e;
    }
    if (latest?.lighter && (!best || closest > best.jaccard)) {
      best = { jaccard: closest, match: latest };
    }
  }
  return best ? { outcome: best.match.outcome } : null;
}

/** A thought from an earlier entry, for spotting what has gone quiet (PRD R25). */
export interface SeenThought {
  text: string;
  /** The entry (dump) it came from: saying it twice in one entry isn't coming back. */
  dumpId: number;
  createdAt: number;
  /** It ended in Release: it still counts, but its words are never quoted back. */
  letGo: boolean;
}

/**
 * What came up in more than one earlier entry and in none of the `recent` texts: the words last
 * used for each, newest first, at most `most` of them. The same strict matching as above, so a
 * thought is only called quiet when nothing close to it came up.
 */
export function findQuiet(
  recent: readonly string[],
  earlier: readonly SeenThought[],
  most: number,
): string[] {
  const now = recent.map(prepare);
  const seen = earlier
    .map((e) => ({ ...e, prepared: prepare(e.text) }))
    .sort((a, b) => b.createdAt - a.createdAt);
  const grouped = new Set<(typeof seen)[number]>();
  const quiet: string[] = [];
  for (const latest of seen) {
    if (quiet.length >= most) break;
    if (grouped.has(latest)) continue;
    const others = seen.filter((o) => o !== latest && closeness(latest.prepared, o.prepared) > 0);
    for (const o of others) grouped.add(o);
    const cameBefore = others.some((o) => o.dumpId !== latest.dumpId);
    const cameNow = [latest, ...others].some((t) => now.some((r) => closeness(t.prepared, r) > 0));
    if (cameBefore && !cameNow && !latest.letGo) quiet.push(latest.text);
  }
  return quiet;
}

/** Something that helped before. Never quotes the earlier thought, and never a count (H-24). */
export function describeCameBack(cameBack: CameBack): string {
  return `One of these has visited before. Last time you chose ${OUTCOMES[cameBack.outcome].label}, and felt lighter after.`;
}
