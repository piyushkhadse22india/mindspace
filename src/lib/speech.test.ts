import { describe, expect, it, vi } from 'vitest';
import {
  appendDictated,
  createDictation,
  getRecognitionConstructor,
  mapRecognitionError,
  type Recognition,
} from './speech';

class FakeRecognition implements Recognition {
  static last: FakeRecognition | undefined;
  continuous = false;
  interimResults = false;
  lang = '';
  onresult: Recognition['onresult'] = null;
  onerror: Recognition['onerror'] = null;
  onend: Recognition['onend'] = null;
  onstart: Recognition['onstart'] = null;
  starts = 0;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    this.starts++;
    this.onstart?.();
  }
  stop() {
    this.onend?.();
  }
  abort() {}
}

function lastRecognition(): FakeRecognition {
  if (!FakeRecognition.last) throw new Error('No recognition created');
  return FakeRecognition.last;
}

function handlers() {
  return {
    onFinal: vi.fn<(t: string) => void>(),
    onInterim: vi.fn<(t: string) => void>(),
    onListeningChange: vi.fn<(l: boolean) => void>(),
    onError: vi.fn(),
  };
}

function result(transcript: string, isFinal: boolean) {
  return { isFinal, 0: { transcript } };
}

describe('getRecognitionConstructor', () => {
  it('prefers the standard name and falls back to the webkit one', () => {
    expect(getRecognitionConstructor({})).toBeUndefined();
    expect(getRecognitionConstructor({ webkitSpeechRecognition: FakeRecognition })).toBe(
      FakeRecognition,
    );
  });
});

describe('createDictation', () => {
  it('configures continuous recognition and reports final and interim text', () => {
    const h = handlers();
    const d = createDictation(FakeRecognition, h, 'en-IN');
    const rec = lastRecognition();
    expect(rec).toMatchObject({ continuous: true, interimResults: true, lang: 'en-IN' });
    d.start();
    expect(h.onListeningChange).toHaveBeenCalledWith(true);
    rec.onresult?.({ resultIndex: 0, results: [result(' hello ', true), result('wor', false)] });
    expect(h.onFinal).toHaveBeenCalledWith('hello');
    expect(h.onInterim).toHaveBeenLastCalledWith('wor');
  });

  it('restarts after the browser ends on a pause, until stopped', () => {
    const h = handlers();
    const d = createDictation(FakeRecognition, h, 'en');
    const rec = lastRecognition();
    d.start();
    rec.onend?.(); // browser timed out
    expect(rec.starts).toBe(2);
    d.stop();
    expect(h.onListeningChange).toHaveBeenLastCalledWith(false);
  });

  it('stops and reports permission errors, ignores silence', () => {
    const h = handlers();
    const d = createDictation(FakeRecognition, h, 'en');
    const rec = lastRecognition();
    d.start();
    rec.onerror?.({ error: 'no-speech' });
    expect(h.onError).not.toHaveBeenCalled();
    rec.onerror?.({ error: 'not-allowed' });
    expect(h.onError).toHaveBeenCalledWith('not-allowed');
    rec.onend?.();
    expect(rec.starts).toBe(1);
  });
});

describe('mapRecognitionError', () => {
  it.each([
    ['no-speech', null],
    ['aborted', null],
    ['service-not-allowed', 'not-allowed'],
    ['network', 'network'],
    ['audio-capture', 'unavailable'],
  ])('%s → %s', (code, expected) => {
    expect(mapRecognitionError(code)).toBe(expected);
  });
});

describe('appendDictated', () => {
  it('joins with one space unless whitespace is already there', () => {
    expect(appendDictated('', 'hi')).toBe('hi');
    expect(appendDictated('one', 'two')).toBe('one two');
    expect(appendDictated('one\n', 'two')).toBe('one\ntwo');
    expect(appendDictated('one', '')).toBe('one');
  });
});
