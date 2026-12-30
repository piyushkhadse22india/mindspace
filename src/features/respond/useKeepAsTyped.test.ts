import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKeepAsTyped } from './useKeepAsTyped';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function box(words: string, keep = vi.fn(() => Promise.resolve()), id = 1) {
  const view = renderHook(
    (typed: string) => {
      useKeepAsTyped(id, typed, keep);
    },
    { initialProps: words },
  );
  return { ...view, keep };
}
const later = () => act(() => vi.advanceTimersByTimeAsync(2000));

describe('words in the box of a step (REV8-11)', () => {
  it('are written once, and not again while nothing changes', async () => {
    const { rerender, keep } = box('');
    rerender('Open the f');
    await later();
    rerender('Open the f');
    await later();
    expect(keep.mock.calls).toEqual([[1, 'Open the f']]);
  });

  it('are left alone when the box opens again: another tab may have newer ones (REV8-18)', async () => {
    const before = box('');
    before.rerender('Open the form');
    await later();
    before.unmount();
    const { keep, unmount } = box('Open the form');
    await later();
    unmount();
    expect(keep).not.toHaveBeenCalled();
  });

  it('that couldn’t be written are tried again at the next chance', async () => {
    const keep = vi.fn(() => Promise.resolve()).mockRejectedValueOnce(new Error('locked'));
    const { rerender, unmount } = box('', keep);
    rerender('Open the form');
    await later();
    expect(keep).toHaveBeenCalledTimes(1);
    unmount();
    expect(keep.mock.calls).toEqual([
      [1, 'Open the form'],
      [1, 'Open the form'],
    ]);
  });

  it('that couldn’t be written before the box closed are written when it opens again', async () => {
    const locked = box(
      '',
      vi.fn(() => Promise.reject(new Error('locked'))),
    );
    locked.rerender('Open the form');
    locked.unmount();
    await later();
    // Only that thought's.
    const other = box('Something else', undefined, 2);
    const { keep, unmount } = box('Open the form');
    await later();
    expect(keep.mock.calls).toEqual([[1, 'Open the form']]);
    expect(other.keep).not.toHaveBeenCalled();
    unmount();
    // Written now, so not once more after that.
    const again = box('Open the form');
    await later();
    expect(again.keep).not.toHaveBeenCalled();
  });
});
