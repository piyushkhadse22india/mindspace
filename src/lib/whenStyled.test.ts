import { afterEach, describe, expect, it, vi } from 'vitest';
import { whenStyled } from './whenStyled';

/** A stylesheet that hasn't arrived, or has. */
function sheet({ here = false, failed = false } = {}) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  Object.defineProperty(link, 'sheet', { value: here ? {} : null });
  if (failed) link.dataset.failed = '';
  document.body.append(link);
  return link;
}
afterEach(() => {
  for (const link of document.querySelectorAll('link')) link.remove();
});
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('starting the app', () => {
  it('is at once when nothing is missing, or it never will be here', () => {
    const start = vi.fn();
    whenStyled(start);
    expect(start).toHaveBeenCalledTimes(1);
    sheet({ here: true });
    sheet({ failed: true });
    whenStyled(start);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it.each(['load', 'error'])('waits for styles still on their way, until: %s', async (end) => {
    const start = vi.fn();
    const first = sheet();
    const second = sheet();
    whenStyled(start);
    first.dispatchEvent(new Event('load'));
    await tick();
    expect(start).not.toHaveBeenCalled();
    second.dispatchEvent(new Event(end));
    await tick();
    expect(start).toHaveBeenCalledOnce();
  });
});
