import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetQuestion, keepQuestion, readQuestion } from './openQuestion';

const KEY = 'mindspace.question';
const nothing = { cameUp: false, open: null };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the safety question over a reload (H-28)', () => {
  it('is kept until it is answered; after that only that it came up', () => {
    expect(readQuestion()).toEqual(nothing);
    const open = { dumpId: 7, night: true, resume: { separated: true }, closing: true } as const;
    keepQuestion(open);
    expect(readQuestion()).toEqual({ cameUp: true, open });
    keepQuestion(null);
    expect(readQuestion()).toEqual({ cameUp: true, open: null });
    expect(sessionStorage.getItem(KEY)).toBe('{"open":null}');
  });

  it('takes nothing on trust', () => {
    for (const raw of ['{', '"x"', '{"open":{"dumpId":"7"}}', '{"open":{"dumpId":1.5}}']) {
      sessionStorage.setItem(KEY, raw);
      expect(readQuestion().open).toBeNull();
    }
    sessionStorage.setItem(KEY, '{"open":{"dumpId":7,"night":"x","closing":1,"text":"words"}}');
    expect(readQuestion().open).toEqual({ dumpId: 7, night: false });
  });

  it('leaves no trace once everything is erased, until it comes up again', () => {
    keepQuestion({ dumpId: 7, night: false });
    forgetQuestion();
    keepQuestion(null);
    expect(sessionStorage.getItem(KEY)).toBeNull();
    keepQuestion({ dumpId: 8, night: false });
    expect(readQuestion().cameUp).toBe(true);
  });

  it('does without where the browser refuses', () => {
    const refuse = () => {
      throw new DOMException('no', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
    keepQuestion({ dumpId: 7, night: false });
    forgetQuestion();
    expect(readQuestion()).toEqual(nothing);
  });
});
