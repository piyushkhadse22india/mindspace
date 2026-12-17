import { describe, expect, it } from 'vitest';
import { MAX_DUMP_LENGTH } from './dump';
import { appendCaptured, parseLaunchCapture, withoutCaptureParams } from './capture';

const q = (params: Record<string, string>) => `?${new URLSearchParams(params).toString()}`;

describe('parseLaunchCapture', () => {
  it('ignores ordinary launches and unrelated parameters', () => {
    expect(parseLaunchCapture('')).toBeNull();
    expect(parseLaunchCapture('?utm_source=x')).toBeNull();
  });

  it('recognises the shortcut, with nothing to add', () => {
    expect(parseLaunchCapture('?capture=1')).toEqual({ text: '' });
    expect(parseLaunchCapture('?capture')).toEqual({ text: '' });
  });

  it('joins title, text and url one per line', () => {
    expect(
      parseLaunchCapture(
        q({ title: 'Rent', text: 'Landlord wants more', url: 'https://x.test/a' }),
      ),
    ).toEqual({ text: 'Rent\nLandlord wants more\nhttps://x.test/a' });
  });

  it('skips parts repeated inside another (Android puts the link in the text)', () => {
    expect(
      parseLaunchCapture(q({ text: 'Look at this https://x.test/a', url: 'https://x.test/a' })),
    ).toEqual({ text: 'Look at this https://x.test/a' });
    expect(parseLaunchCapture(q({ title: 'Exams', text: 'Exams next week' }))).toEqual({
      text: 'Exams next week',
    });
    expect(parseLaunchCapture(q({ title: 'Same', text: 'Same' }))).toEqual({ text: 'Same' });
  });

  it('treats empty or blank parameters as nothing shared', () => {
    expect(parseLaunchCapture('?text=')).toEqual({ text: '' });
    expect(parseLaunchCapture(q({ title: '   ', text: '\n\t', url: '' }))).toEqual({ text: '' });
  });

  it('keeps odd input as plain text: markup, control characters, line endings, encodings', () => {
    const text = '<img src=x onerror=alert(1)>\r\nline two\u0000\u0007 ✓ नमस्ते';
    expect(parseLaunchCapture(q({ text }))).toEqual({
      text: '<img src=x onerror=alert(1)>\nline two ✓ नमस्ते',
    });
    // Broken percent-encoding never throws: the bad bytes become a replacement character.
    expect(parseLaunchCapture('?text=%E0%A4%A')).toEqual({ text: '\uFFFD%A' });
    expect(parseLaunchCapture('?text=a+b%20c')).toEqual({ text: 'a b c' });
  });

  it('caps huge shares at the dump length', () => {
    const huge = 'x'.repeat(MAX_DUMP_LENGTH * 3);
    const found = parseLaunchCapture(q({ title: 'y'.repeat(500), text: huge, url: huge }));
    expect(found?.text.length).toBe(MAX_DUMP_LENGTH);
    expect(found?.text.startsWith('y')).toBe(true);
  });
});

describe('withoutCaptureParams', () => {
  it('removes only the capture parameters and keeps the path and hash', () => {
    expect(withoutCaptureParams('https://a.test/mindspace/?text=hi&title=t&url=u')).toBe(
      '/mindspace/',
    );
    expect(withoutCaptureParams('https://a.test/mindspace/?capture=1#help')).toBe(
      '/mindspace/#help',
    );
    expect(withoutCaptureParams('https://a.test/mindspace/?text=hi&keep=1')).toBe(
      '/mindspace/?keep=1',
    );
  });
});

describe('appendCaptured', () => {
  it('adds shared words below the draft, or fills an empty box', () => {
    expect(appendCaptured('', 'shared')).toBe('shared');
    expect(appendCaptured('my draft  \n', 'shared')).toBe('my draft\n\nshared');
    expect(appendCaptured('my draft', '')).toBe('my draft');
  });

  it('never goes past the dump length', () => {
    const full = 'a'.repeat(MAX_DUMP_LENGTH - 3);
    expect(appendCaptured(full, 'shared words').length).toBe(MAX_DUMP_LENGTH);
  });
});
