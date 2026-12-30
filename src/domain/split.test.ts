import { describe, expect, it } from 'vitest';
import { joinThoughts, MAX_THOUGHTS, splitAt, splitIntoThoughts } from './split';

describe('splitIntoThoughts', () => {
  it('returns nothing for empty text', () => {
    expect(splitIntoThoughts('  \n ')).toEqual([]);
  });

  it('splits on line breaks and sentence ends', () => {
    expect(
      splitIntoThoughts(
        'Presentation is on Monday.\nMy friend seemed upset with me! What if I fail the exam?',
      ),
    ).toEqual([
      'Presentation is on Monday.',
      'My friend seemed upset with me!',
      'What if I fail the exam?',
    ]);
  });

  it('keeps abbreviations inside one thought', () => {
    expect(splitIntoThoughts('I have to see Dr. Mehta about my back pain tomorrow.')).toEqual([
      'I have to see Dr. Mehta about my back pain tomorrow.',
    ]);
  });

  it('splits long unpunctuated dictation at joining phrases', () => {
    const spoken =
      'i have not started the slides for monday and my manager will see them first ' +
      'and also my friend has not replied to my message since yesterday ' +
      'and what if i do not get the promotion this year';
    expect(splitIntoThoughts(spoken)).toEqual([
      'I have not started the slides for monday and my manager will see them first',
      'My friend has not replied to my message since yesterday',
      'What if I do not get the promotion this year',
    ]);
  });

  it('leaves short unpunctuated text alone even with a joining phrase', () => {
    expect(splitIntoThoughts('rent is due and also the bills')).toEqual([
      'Rent is due and also the bills',
    ]);
  });

  it('never strands a fragment of fewer than three words when splitting dictation', () => {
    const spoken =
      'one two three four five six seven eight nine ten eleven twelve thirteen fourteen ' +
      'fifteen sixteen seventeen eighteen nineteen twenty twenty-one plus rent';
    expect(splitIntoThoughts(spoken)).toHaveLength(1);
  });

  it('joins one- and two-word fragments onto a neighbour', () => {
    expect(splitIntoThoughts('Ugh. I keep replaying the meeting. So awkward.')).toEqual([
      'Ugh. I keep replaying the meeting. So awkward.',
    ]);
  });

  it('drops exact repeats, ignoring case and punctuation', () => {
    expect(
      splitIntoThoughts('I am so behind on work. I AM SO BEHIND ON WORK! Sleep is bad.'),
    ).toEqual(['I am so behind on work.', 'Sleep is bad.']);
  });

  it(`caps the number of thoughts at ${MAX_THOUGHTS}`, () => {
    const many = Array.from({ length: 20 }, (_, i) => `Worry number ${i + 1} here.`).join(' ');
    const result = splitIntoThoughts(many);
    expect(result).toHaveLength(MAX_THOUGHTS);
    expect(result.at(-1)).toContain('Worry number 20 here.');
  });

  it('capitalises the pronoun I left lower-case by dictation', () => {
    expect(splitIntoThoughts("i think i'm behind and i know it")).toEqual([
      "I think I'm behind and I know it",
    ]);
    expect(splitIntoThoughts('pi is irrational in india')).toEqual(['Pi is irrational in india']);
  });

  it('capitalises the start of each thought', () => {
    expect(splitIntoThoughts('money is tight this month.\nsleep has been bad all week')).toEqual([
      'Money is tight this month.',
      'Sleep has been bad all week',
    ]);
  });
});

describe('splitAt and joinThoughts', () => {
  it('splits at a caret and refuses empty sides', () => {
    expect(splitAt('Work deadline. family dinner', 15)).toEqual([
      'Work deadline.',
      'Family dinner',
    ]);
    expect(splitAt('abc', 0)).toBeNull();
    expect(splitAt('abc', 3)).toBeNull();
  });

  it.each([
    ['inside a word, before it', 'Call the bank today', 11, 'Call the', 'Bank today'],
    ['inside the last word', 'Call the bank', 12, 'Call the', 'Bank'],
    ['inside the first word, after it', 'Call the bank', 2, 'Call', 'The bank'],
    ['at the end of a word', 'Call the bank', 4, 'Call', 'The bank'],
    ['at the start of a word', 'Call the bank', 5, 'Call', 'The bank'],
    ['in text written without spaces', '明日の会議が心配', 4, '明日の会', '議が心配'],
  ])('never cuts a word in two (QA-9): %s', (_, text, at, left, right) => {
    expect(splitAt(text, at)).toEqual([left, right]);
  });

  it('joins with one space and tolerates empty sides', () => {
    expect(joinThoughts(' a ', ' b ')).toBe('a b');
    expect(joinThoughts('', 'b')).toBe('b');
    expect(joinThoughts('a', ' ')).toBe('a');
  });
});
