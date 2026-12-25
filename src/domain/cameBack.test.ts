import { describe, expect, it } from 'vitest';
import {
  contentWords,
  describeCameBack,
  findCameBack,
  isCloseMatch,
  normaliseForMatching,
  overlap,
  type EarlierThought,
} from './cameBack';

describe('normaliseForMatching', () => {
  it('lower-cases and strips punctuation, apostrophes and Latin accents', () => {
    expect(normaliseForMatching('Café: I can’t   SLEEP — résumé!!')).toBe(
      'cafe i cant sleep resume',
    );
  });

  it('keeps Devanagari vowel signs, which are part of the word', () => {
    expect(normaliseForMatching('परीक्षा की चिंता')).toBe('परीक्षा की चिंता');
  });
});

describe('contentWords', () => {
  it('drops stopwords, single letters and repeats', () => {
    expect([...contentWords('I am worried about the rent, the RENT is due on Friday')]).toEqual([
      'rent',
      'due',
      'friday',
    ]);
  });

  it('trims English endings, so forms of one word agree', () => {
    const one = (text: string) => [...contentWords(text)].join(' ');
    expect(one('failing')).toBe(one('failed'));
    expect(one('exams')).toBe(one('exam'));
    expect(one('slides')).toBe(one('slide'));
    expect(one('planning')).toBe(one('plan'));
    expect(one('bosses')).toBe(one('boss'));
    // Short words and other scripts are left alone.
    expect(one('gas bed')).toBe('gas bed');
    expect(one('परीक्षा')).toBe('परीक्षा');
  });

  it('ignores links: two videos don’t share anything', () => {
    expect(contentWords('https://www.youtube.com/watch?v=abc').size).toBe(0);
  });

  it('drops Hinglish and Hindi function words too', () => {
    expect([...contentWords('mujhe exam ki tension hai')]).toEqual(['exam', 'tension']);
    expect([...contentWords('मुझे परीक्षा की चिंता है')]).toEqual(['परीक्षा', 'चिंता']);
  });

  it('is empty for text with no content words', () => {
    expect(contentWords('and so it is, I am.').size).toBe(0);
  });
});

describe('overlap', () => {
  it('counts shared words and the Jaccard similarity', () => {
    expect(overlap(new Set(['a', 'b', 'c']), new Set(['b', 'c', 'd']))).toEqual({
      shared: 2,
      jaccard: 0.5,
    });
    expect(overlap(new Set(), new Set())).toEqual({ shared: 0, jaccard: 0 });
  });
});

describe('isCloseMatch', () => {
  it.each([
    ['Worried the rent is due on Friday', 'The rent is due Friday and I’m worried', true],
    ['Presentation on Monday, no slides yet', 'Monday presentation and still no slides', true],
    ['Mum seemed upset at dinner', 'Mum seemed upset', true],
    ['Résumé gap worries recruiters', 'resume gap worries recruiters', true],
    // The same words again, however short; but not one lone word.
    ['I hate my job', 'I hate my job.', true],
    ['Work', 'work', false],
    // Rewordings of a short worry (UX2-6).
    ['What if I fail the exam', 'I’m scared I will fail my exam', true],
    ['Failure at work', 'Failure as a parent', false],
    // Opposites never match (QA2-6).
    ['Priya likes my new project idea', 'Priya doesn’t like my new project idea', false],
    ['exam ki taiyari nahi hui', 'exam ki taiyari hui', false],
    ['https://www.youtube.com/watch?v=a', 'https://www.youtube.com/watch?v=b', false],
    ['Worried about the rent and my job and my sister', 'Worried about the rent', false],
    ['Friend seemed upset with me', 'Exam results come out Friday', false],
  ] as const)('“%s” ~ “%s” → %s', (a, b, expected) => {
    expect(isCloseMatch(a, b)).toBe(expected);
    expect(isCloseMatch(b, a)).toBe(expected);
  });

  it('accepts two shared words only when little else differs', () => {
    expect(isCloseMatch('slides Monday', 'Monday slides')).toBe(true);
    // 2 shared of 3 distinct is enough; 2 of 4 isn't.
    expect(isCloseMatch('slides Monday', 'slides Monday boss')).toBe(true);
    expect(isCloseMatch('slides Monday boss', 'slides Monday rent')).toBe(false);
    expect(isCloseMatch('slides', 'slides')).toBe(false);
  });

  it('needs a Jaccard of at least 0.5', () => {
    // 3 shared of 6 distinct = 0.5: a match.
    expect(isCloseMatch('rent landlord friday', 'rent landlord friday email bank loan')).toBe(true);
    // 3 shared of 7 distinct < 0.5: not a match.
    expect(isCloseMatch('rent landlord friday', 'rent landlord friday email bank loan car')).toBe(
      false,
    );
  });
});

const earlier = (
  text: string,
  outcome: EarlierThought['outcome'],
  dumpId: number,
  createdAt: number,
  lighter = true,
): EarlierThought => ({ text, outcome, dumpId, createdAt, lighter });

describe('findCameBack', () => {
  it('finds the most recent matching thought from another entry', () => {
    const result = findCameBack(
      [{ text: 'The rent is due on Friday and I am worried', dumpId: 9 }],
      [
        earlier('Worried that the rent is due Friday', 'act', 1, 100),
        earlier('Rent due Friday, worried again', 'plan', 2, 200),
        earlier('Friend seemed upset', 'release', 3, 300),
      ],
    );
    expect(result).toEqual({ outcome: 'plan' });
  });

  it('only when last time ended lighter: an older good time doesn’t count', () => {
    const now = [{ text: 'Rent due Friday', dumpId: 9 }];
    const old = earlier('Rent due Friday', 'act', 1, 100);
    expect(findCameBack(now, [old, earlier('Rent due Friday', 'plan', 2, 200, false)])).toBeNull();
    expect(findCameBack(now, [old])).toEqual({ outcome: 'act' });
  });

  it('ignores thoughts from the same entry', () => {
    expect(
      findCameBack(
        [{ text: 'Rent due Friday worried', dumpId: 4 }],
        [earlier('Rent due Friday worried', 'act', 4, 100)],
      ),
    ).toBeNull();
  });

  it('returns null when nothing is close enough', () => {
    expect(
      findCameBack(
        [{ text: 'Exam results come out next week', dumpId: 2 }],
        [earlier('Rent due Friday worried', 'act', 1, 100)],
      ),
    ).toBeNull();
    expect(findCameBack([], [])).toBeNull();
  });

  it('picks the just-sorted thought with the closest match', () => {
    const result = findCameBack(
      [
        { text: 'slides Monday boss angry email', dumpId: 5 },
        { text: 'sister birthday present forgot', dumpId: 5 },
      ],
      [
        earlier('slides Monday boss', 'act', 1, 100),
        earlier('forgot sister birthday present', 'release', 2, 50),
      ],
    );
    expect(result?.outcome).toBe('release');
  });
});

describe('describeCameBack', () => {
  it('says what helped, once, with no count and no quote', () => {
    expect(describeCameBack({ outcome: 'release' })).toBe(
      'One of these has visited before. Last time you chose Release, and felt lighter after.',
    );
  });
});
