import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASK_WITHIN_MS, saveWords } from './saveWords';

const HEAVY = 'I want to die';
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('words written in a step (H-30)', () => {
  it('go on once ordinary ones are saved, and fail when they aren’t', async () => {
    const ask = vi.fn();
    expect(await saveWords('Open the form', () => Promise.resolve(), ask)).toBe(true);
    await expect(
      saveWords('Open the form', () => Promise.reject(new Error('disk')), ask),
    ).rejects.toThrow('disk');
    expect(ask).not.toHaveBeenCalled();
  });

  it('are saved before the question says so', async () => {
    let saved = false;
    const ask = vi.fn(() => {
      expect(saved).toBe(true);
    });
    const save = async () => {
      await new Promise((r) => setTimeout(r, ASK_WITHIN_MS - 1));
      saved = true;
    };
    const going = saveWords(HEAVY, save, ask);
    await vi.advanceTimersByTimeAsync(ASK_WITHIN_MS - 1);
    expect(await going).toBe(false);
    expect(ask).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ['fails', () => Promise.reject(new Error('disk'))],
    ['never answers', () => new Promise<void>(() => undefined)],
  ])('are asked about even when storage %s (REV8-5)', async (_, save) => {
    const ask = vi.fn();
    const going = saveWords(HEAVY, save, ask);
    await vi.advanceTimersByTimeAsync(ASK_WITHIN_MS);
    expect(await going).toBe(false);
    expect(ask).toHaveBeenCalledOnce();
  });
});
