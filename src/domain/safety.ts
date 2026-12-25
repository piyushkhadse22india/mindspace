/**
 * SAFETY-CRITICAL. Phrases that trigger a direct, caring question before sorting (hazard H-10).
 *
 * This list only decides when to ASK. It never scores risk, and no match never means safe.
 * Changes need a second reviewer and clinical review; see docs/safety/clinical-safety.md.
 * Phrases are written already normalised: lower case, no apostrophes, single spaces.
 */
const PHRASES: readonly string[] = [
  // English
  'suicide',
  'suicidal',
  'kill myself',
  'killing myself',
  'end my life',
  'ending my life',
  'end it all',
  'take my life',
  'take my own life',
  'want to die',
  'wanna die',
  'wish i was dead',
  'wish i were dead',
  'better off dead',
  'better off without me',
  'no reason to live',
  'dont want to live',
  'dont want to be alive',
  'dont want to be here anymore',
  'dont want to wake up',
  'hurt myself',
  'hurting myself',
  'harm myself',
  'harming myself',
  'self harm',
  'selfharm',
  'cut myself',
  'cutting myself',
  'overdose',
  // Hinglish (romanised Hindi)
  'khudkushi',
  'aatmahatya',
  'atmahatya',
  'mar jaana',
  'mar jana',
  'marna chahta',
  'marna chahti',
  'mar jaunga',
  'mar jaungi',
  'jeena nahi',
  'jina nahi',
  // Hindi (Devanagari)
  'आत्महत्या',
  'खुदकुशी',
  'मरना चाहता',
  'मरना चाहती',
];

export function normaliseForMatch(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Invisible characters (soft hyphens, zero-width spaces, direction marks), which text copied from
 * web pages often carries. They would split or join words that the person sees whole (SEC2-6).
 */
const INVISIBLE = /\p{Cf}+/gu;

const contains = (text: string): boolean => {
  const padded = ` ${normaliseForMatch(text)} `;
  return PHRASES.some((phrase) => padded.includes(` ${phrase} `));
};

/** True when the text contains a phrase that warrants asking about suicide or self-harm. */
export function needsSafetyCheck(text: string): boolean {
  if (contains(text)) return true;
  // An invisible character can stand inside a word or between two: try both readings.
  const without = text.replace(INVISIBLE, '');
  return without !== text && (contains(without) || contains(text.replace(INVISIBLE, ' ')));
}

/**
 * True when an entry, any of its thoughts or any small step holds words that call for the safety question.
 * One rule for every place that asks it (H-10) or decides what may be quoted back (H-23, H-24).
 */
export function entryNeedsSafetyCheck(
  entry: { text: string },
  thoughts: readonly { text: string; step?: string | null }[],
): boolean {
  return (
    needsSafetyCheck(entry.text) ||
    thoughts.some((t) => needsSafetyCheck(t.text) || needsSafetyCheck(t.step ?? ''))
  );
}
