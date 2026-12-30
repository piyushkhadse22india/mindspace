import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKeepAsTyped } from './useKeepAsTyped';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function box(words: string, stored: string, keep = vi.fn(() => Promise.resolve())) {
  const view = renderHook(
    (typed: string) => {
      useKeepAsTyped(1, typed, keep, stored);
    },
    { initialProps: words },
  );
  return { ...view, keep };
}
const later = () => act(() => vi.advanceTimersByTimeAsync(2000));

describe('words in the box of a step (REV8-11)', () => {
  it('are written once, and not again while nothing changes', async () => {
    const { rerender, keep } = box('', '');
    rerender('Open the f');
    await later();
    rerender('Open the f');
    await later();
    expect(keep.mock.calls).toEqual([[1, 'Open the f']]);
  });

  it('are written when the box opens with some that storage doesn’t have', async () => {
    const { keep, unmount } = box('Open the form', '');
    await later();
    unmount();
    expect(keep.mock.calls).toEqual([[1, 'Open the form']]);
  });

  it('that couldn’t be written are tried again at the next chance', async () => {
    const keep = vi.fn(() => Promise.resolve()).mockRejectedValueOnce(new Error('locked'));
    const { rerender, unmount } = box('', '', keep);
    rerender('Open the form');
    await later();
    expect(keep).toHaveBeenCalledTimes(1);
    unmount();
    expect(keep.mock.calls).toEqual([
      [1, 'Open the form'],
      [1, 'Open the form'],
    ]);
  });
});
