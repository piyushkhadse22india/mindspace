import { describe, expect, it } from 'vitest';
import { MAX_DUMP_LENGTH, normaliseDumpText, validateDumpText } from './dump';

describe('normaliseDumpText', () => {
  it('trims outer whitespace and unifies line endings', () => {
    expect(normaliseDumpText('  one\r\ntwo\rthree  ')).toBe('one\ntwo\nthree');
  });

  it('removes control characters but keeps tabs and newlines', () => {
    expect(normaliseDumpText('a\u0000b\u0007c\td\ne\u009F')).toBe('abc\td\ne');
  });
});

describe('validateDumpText', () => {
  it('rejects empty and whitespace-only text', () => {
    expect(validateDumpText('')).toEqual({ ok: false, reason: 'empty' });
    expect(validateDumpText(' \n\t ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('rejects text over the limit', () => {
    expect(validateDumpText('a'.repeat(MAX_DUMP_LENGTH + 1))).toEqual({
      ok: false,
      reason: 'too-long',
    });
  });

  it('accepts text at the limit and returns it normalised', () => {
    expect(validateDumpText(` ${'a'.repeat(MAX_DUMP_LENGTH)} `)).toEqual({
      ok: true,
      text: 'a'.repeat(MAX_DUMP_LENGTH),
    });
  });

  it('keeps markup-like text as plain text', () => {
    const text = '<img src=x onerror=alert(1)>';
    expect(validateDumpText(text)).toEqual({ ok: true, text });
  });
});
