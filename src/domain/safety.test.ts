import { describe, expect, it } from 'vitest';
import { needsSafetyCheck, normaliseForMatch } from './safety';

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

  it('matches whole words only', () => {
    expect(needsSafetyCheck('suicideprevention')).toBe(false);
  });
});

describe('normaliseForMatch', () => {
  it('lower-cases, removes apostrophes and collapses punctuation', () => {
    expect(normaliseForMatch('  Don’t—WANT to... live!! ')).toBe('dont want to live');
  });
});
