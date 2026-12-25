import { describe, expect, it } from 'vitest';
import { MAX_DUMP_LENGTH } from './dump';
import {
  appendCaptured,
  capturedFits,
  joinShared,
  parseLaunch,
  withoutCaptureParams,
} from './capture';

describe('parseLaunch', () => {
  it('tells the shortcut, a share and an ordinary launch apart', () => {
    expect(parseLaunch('')).toBeNull();
    expect(parseLaunch('?utm_source=x')).toBeNull();
    expect(parseLaunch('?capture=1')).toBe('shortcut');
    expect(parseLaunch('?capture')).toBe('shortcut');
    expect(parseLaunch('?capture=shared')).toBe('shared');
    // A link can't put words in the box: only the worker hands them over (SEC2-7).
    expect(parseLaunch('?text=Your+plan+has+expired')).toBeNull();
  });
});

describe('joinShared', () => {
  it('joins title, text and url one per line', () => {
    expect(
      joinShared({ title: 'Rent', text: 'Landlord wants more', url: 'https://x.test/a' }),
    ).toEqual({ text: 'Rent\nLandlord wants more\nhttps://x.test/a' });
  });

  it('skips parts repeated inside another (Android puts the link in the text)', () => {
    expect(joinShared({ text: 'Look at this https://x.test/a', url: 'https://x.test/a' })).toEqual({
      text: 'Look at this https://x.test/a',
    });
    expect(joinShared({ title: 'Exams', text: 'Exams next week' })).toEqual({
      text: 'Exams next week',
    });
    expect(joinShared({ title: 'Same', text: 'Same' })).toEqual({ text: 'Same' });
  });

  it('treats empty, blank or odd parts as nothing shared', () => {
    expect(joinShared({})).toEqual({ text: '' });
    expect(joinShared({ title: '   ', text: '\n\t', url: '' })).toEqual({ text: '' });
    expect(joinShared({ text: 42 } as unknown as { text: string })).toEqual({ text: '' });
  });

  it('keeps markup as plain text and drops control characters', () => {
    const text = '<img src=x onerror=alert(1)>\r\nline two\u0000\u0007 ✓ नमस्ते';
    expect(joinShared({ text })).toEqual({
      text: '<img src=x onerror=alert(1)>\nline two ✓ नमस्ते',
    });
  });

  it('drops invisible characters and direction marks, and keeps joiners', () => {
    expect(joinShared({ text: 'a\u200bb\u00adc \u202egnp.exe\u202c' })).toEqual({
      text: 'abc gnp.exe',
    });
    const family = '👩\u200d👧 क्\u200dष';
    expect(joinShared({ text: family })).toEqual({ text: family });
  });

  it('caps huge shares at the dump length and says that they were cut', () => {
    const huge = 'x'.repeat(MAX_DUMP_LENGTH * 3);
    const found = joinShared({ title: 'y'.repeat(500), text: huge, url: huge });
    expect(found.text.length).toBe(MAX_DUMP_LENGTH);
    expect(found.text.startsWith('y')).toBe(true);
    expect(found.truncated).toBe(true);
    // Never half an emoji at the cut.
    const emoji = joinShared({ text: 'a'.repeat(MAX_DUMP_LENGTH - 1) + '😀 and more' });
    expect(emoji).toEqual({ text: 'a'.repeat(MAX_DUMP_LENGTH - 1), truncated: true });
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

  it('never adds the same words twice', () => {
    expect(appendCaptured('mine\n\nshared', 'shared')).toBe('mine\n\nshared');
    const full = 'a'.repeat(MAX_DUMP_LENGTH - 6) + 'shared';
    expect(appendCaptured(full, 'shared')).toBe(full);
    expect(capturedFits(full, 'shared')).toBe(true);
  });

  it('never goes past the dump length', () => {
    const full = 'a'.repeat(MAX_DUMP_LENGTH - 3);
    expect(appendCaptured(full, 'shared words').length).toBe(MAX_DUMP_LENGTH);
  });
});
