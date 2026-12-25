import { describe, expect, it } from 'vitest';
import {
  isCompanionName,
  unloadGreeting,
  validateCompanionName,
  welcomeGreeting,
} from './companion';

describe('validateCompanionName', () => {
  it('accepts the invisible joiners some scripts need, only between letters (QA2-12)', () => {
    for (const name of ['می\u200cنا', 'ශ්\u200dරී']) {
      expect(validateCompanionName(name)).toEqual({ ok: true, name });
    }
    expect(validateCompanionName('Laddoo\u200d').ok).toBe(false);
    expect(validateCompanionName('\u200c').ok).toBe(false);
  });

  it('accepts letters in any script, with single spaces and hyphens', () => {
    for (const name of ['Pebble', 'Mo', 'Mary-Jane', 'Old Owl', 'चंदा', 'Zoë', 'こころ', 'Ølé']) {
      expect(validateCompanionName(name)).toEqual({ ok: true, name });
    }
  });

  it('tidies outer and repeated spaces', () => {
    expect(validateCompanionName('  Old    Owl ')).toEqual({ ok: true, name: 'Old Owl' });
  });

  it('refuses empty, too long and other characters', () => {
    expect(validateCompanionName('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(validateCompanionName('a'.repeat(21))).toEqual({ ok: false, reason: 'too-long' });
    expect(validateCompanionName('a'.repeat(20)).ok).toBe(true);
    for (const bad of ['R2D2', 'Mo!', '<b>', 'a--b', '-Mo', 'Mo-', 'a\u200Bb', '😀', 'Mo_Mo']) {
      expect(validateCompanionName(bad)).toEqual({ ok: false, reason: 'characters' });
    }
  });

  it('counts characters as people see them, not UTF-16 units', () => {
    // 20 letters from outside the Basic Multilingual Plane (each two UTF-16 units).
    const name = '𐐷'.repeat(20);
    expect(validateCompanionName(name)).toEqual({ ok: true, name });
    // Devanagari letters with their vowel signs count once each.
    expect(validateCompanionName('चंदा'.repeat(5)).ok).toBe(true);
  });

  it('only treats a valid name as a stored name', () => {
    expect(isCompanionName('Pebble')).toBe(true);
    expect(isCompanionName('')).toBe(false);
    expect(isCompanionName(42)).toBe(false);
    expect(isCompanionName('x'.repeat(40))).toBe(false);
  });
});

describe('greetings', () => {
  it('say nothing extra without a name, so today’s greetings are unchanged', () => {
    expect(unloadGreeting(null, false)).toBeNull();
    expect(unloadGreeting(null, true)).toBeNull();
    expect(welcomeGreeting(null)).toBeNull();
  });

  it('introduce the companion by name, quieter at night', () => {
    expect(unloadGreeting('Pebble', false)).toBe('Hey, it’s Pebble.');
    expect(unloadGreeting('Pebble', true)).toBe('Pebble’s here.');
    expect(welcomeGreeting('Pebble')).toBe('Hi, I’m Pebble.');
  });
});
