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
});
