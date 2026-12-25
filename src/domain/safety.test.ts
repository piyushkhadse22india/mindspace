import { describe, expect, it } from 'vitest';
import { entryNeedsSafetyCheck, needsSafetyCheck, normaliseForMatch } from './safety';

describe('needsSafetyCheck (safety-critical)', () => {
  it.each([
    'Sometimes I think about suicide',
    'I just want to die',
    'I don’t want to be alive anymore',
    "I don't want to wake up tomorrow",
    'thinking of self-harm again',
    'maybe everyone is better off without me',
    'KILL MYSELF',
    'kabhi kabhi khudkushi ka khayal aata hai',
    'main mar jaana chahta hoon',
    'मुझे आत्महत्या के विचार आते हैं',
  ])('asks when the text says: %s', (text) => {
    expect(needsSafetyCheck(text)).toBe(true);
  });

  it.each([
    'Presentation is on Monday and I have not started',
    'My friend seemed upset with me',
    'I could die of embarrassment', // not on the list: the check only asks; it never decides safety
    'diet plan for this week',
    'the killer app idea',
  ])('does not ask for: %s', (text) => {
    expect(needsSafetyCheck(text)).toBe(false);
  });

  it.each([
    ['a soft hyphen inside a word', 'sui\u00adcide'],
    ['a zero-width space inside a word', 'k\u200bill myself'],
    ['a zero-width space between two words', 'kill\u200bmyself'],
    ['direction marks around it', 'I \u202ewant to die\u202c'],
    ['full-width letters', 'ｋｉｌｌ ｍｙｓｅｌｆ'],
  ])('sees through %s (SEC2-6)', (_what, text) => {
    expect(needsSafetyCheck(text)).toBe(true);
  });

  it('checks an entry together with every thought in it', () => {
    expect(entryNeedsSafetyCheck({ text: 'bad day' }, [{ text: 'rent' }])).toBe(false);
    expect(entryNeedsSafetyCheck({ text: 'I want to die' }, [{ text: 'rent' }])).toBe(true);
    expect(
      entryNeedsSafetyCheck({ text: 'bad day' }, [{ text: 'rent' }, { text: 'kill myself' }]),
    ).toBe(true);
  });

  it('checks the small steps in an entry too', () => {
    const thoughts = [
      { text: 'The exam', step: 'I want to die' },
      { text: 'Rent', step: null },
    ];
    expect(entryNeedsSafetyCheck({ text: 'The exam. Rent' }, thoughts)).toBe(true);
    expect(entryNeedsSafetyCheck({ text: 'The exam. Rent' }, thoughts.slice(1))).toBe(false);
  });

  it('matches whole words only', () => {
    expect(needsSafetyCheck('suicideprevention')).toBe(false);
  });
});

describe('normaliseForMatch', () => {
  it('lower-cases, removes apostrophes and collapses punctuation', () => {
    expect(normaliseForMatch('  Don’t—WANT to... live!! ')).toBe('dont want to live');
  });
});
