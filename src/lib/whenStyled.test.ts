import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STYLES_WAIT_MS, whenStyled } from './whenStyled';

const OURS = `${import.meta.env.BASE_URL}assets/index.css`;

/** A stylesheet that hasn't arrived, or has. */
function sheet({ here = false, failed = false, disabled = false, href = OURS } = {}) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  if (href) link.setAttribute('href', href);
  Object.defineProperty(link, 'sheet', { value: here ? {} : null });
  Object.defineProperty(link, 'disabled', { value: disabled });
  if (failed) link.dataset.failed = '';
  document.body.append(link);
  return link;
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  for (const link of document.querySelectorAll('link')) link.remove();
});
const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe('starting the app', () => {
  it('is at once when nothing is missing', () => {
    const start = vi.fn();
    whenStyled(start);
    expect(start).toHaveBeenCalledTimes(1);
    sheet({ here: true });
    whenStyled(start);
    expect(start).toHaveBeenCalledTimes(2);
  });

  // None of these ever says that it has loaded, or matters to the app.
  it.each([
    ['one that failed earlier', { failed: true }],
    ['one that is switched off', { disabled: true }],
    ['one without an address', { href: '' }],
    ['one of somebody else', { href: 'https://example.test/theme.css' }],
  ])('doesn’t wait for %s', (_, link) => {
    const start = vi.fn();
    sheet(link);
    whenStyled(start);
    expect(start).toHaveBeenCalledOnce();
  });

  it.each(['load', 'error'])('waits for styles still on their way, until: %s', async (end) => {
    const start = vi.fn();
    const first = sheet();
    const second = sheet();
    whenStyled(start);
    first.dispatchEvent(new Event('load'));
    await pass();
    expect(start).not.toHaveBeenCalled();
    second.dispatchEvent(new Event(end));
    await pass();
    expect(start).toHaveBeenCalledOnce();
  });

  it('happens in the end, whatever became of them, and once', async () => {
    const start = vi.fn();
    const link = sheet();
    whenStyled(start);
    await pass(STYLES_WAIT_MS - 1);
    expect(start).not.toHaveBeenCalled();
    await pass(1);
    link.dispatchEvent(new Event('load'));
    await pass();
    expect(start).toHaveBeenCalledOnce();
  });
});
