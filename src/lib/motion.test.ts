import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion, withViewTransition } from './motion';

afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition');
  vi.unstubAllGlobals();
});

function setStart(value: unknown) {
  Object.defineProperty(document, 'startViewTransition', {
    value,
    configurable: true,
    writable: true,
  });
}

function stubReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: reduce, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
}

describe('withViewTransition', () => {
  it('just runs the update where the API is missing', () => {
    const update = vi.fn();
    withViewTransition(update);
    expect(update).toHaveBeenCalledOnce();
  });

  it('uses the View Transitions API when available and motion is allowed', () => {
    stubReducedMotion(false);
    const start = vi.fn((cb: () => void) => {
      cb();
    });
    setStart(start);
    const update = vi.fn();
    withViewTransition(update);
    expect(start).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledOnce();
  });

  it('skips the transition when the person prefers reduced motion', () => {
    stubReducedMotion(true);
    const start = vi.fn();
    setStart(start);
    const update = vi.fn();
    withViewTransition(update);
    expect(prefersReducedMotion()).toBe(true);
    expect(start).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledOnce();
  });

  it('still updates if starting the transition throws', () => {
    stubReducedMotion(false);
    setStart(() => {
      throw new Error('nope');
    });
    const update = vi.fn();
    withViewTransition(update);
    expect(update).toHaveBeenCalledOnce();
  });

  it('never animates a change marked animate: false (Help now, the safety check)', () => {
    stubReducedMotion(false);
    const start = vi.fn();
    setStart(start);
    const update = vi.fn();
    withViewTransition(update, { animate: false });
    expect(start).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledOnce();
  });

  it('swallows a skipped transition instead of throwing a page error (QA-11)', async () => {
    stubReducedMotion(false);
    const skipped = () => Promise.reject(new Error('Transition was skipped'));
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    setStart((cb: () => void) => {
      cb();
      return { ready: skipped(), finished: skipped(), updateCallbackDone: Promise.resolve() };
    });
    const update = vi.fn();
    withViewTransition(update);
    await new Promise((r) => setTimeout(r, 0));
    process.off('unhandledRejection', unhandled);
    expect(update).toHaveBeenCalledOnce();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('does not run the update twice if starting throws after running it', () => {
    stubReducedMotion(false);
    setStart((cb: () => void) => {
      cb();
      throw new Error('late failure');
    });
    const update = vi.fn();
    withViewTransition(update);
    expect(update).toHaveBeenCalledOnce();
  });
});
