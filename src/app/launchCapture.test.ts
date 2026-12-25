import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  discardLaunchCapture,
  hasLaunchCapture,
  readLaunchCapture,
  setLaunchCapture,
  takeLaunchCapture,
} from './launchCapture';

afterEach(() => {
  setLaunchCapture(null);
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

/** A window whose service worker answers TAKE_SHARED with `shared` (undefined: never answers). */
function windowWithWorker(shared: unknown, answers = true): Window {
  const controller = {
    postMessage: (message: { type: string }, [port]: MessagePort[]) => {
      if (answers && message.type === 'TAKE_SHARED') port?.postMessage(shared);
    },
  };
  return {
    location: window.location,
    history: window.history,
    navigator: { serviceWorker: { controller } },
  } as unknown as Window;
}

describe('launch capture (ADR 0013)', () => {
  it('takes shared words from the worker once; the address only ever held a flag', async () => {
    window.history.replaceState({ kept: true }, '', '/mindspace/?capture=shared#data');
    readLaunchCapture(windowWithWorker({ title: 'Rent', text: 'Rent is due', url: '' }));
    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/mindspace/');
    expect(window.location.hash).toBe('#data');
    expect(window.history.state).toEqual({ kept: true });
    expect(hasLaunchCapture()).toBe(true);
    expect(await takeLaunchCapture()).toEqual({ text: 'Rent is due' });
    expect(takeLaunchCapture()).toBeNull();
    expect(hasLaunchCapture()).toBe(false);
  });

  it('says so when the worker has nothing, never answers, or isn’t there', async () => {
    window.history.replaceState(null, '', '/mindspace/?capture=shared');
    readLaunchCapture(windowWithWorker(null));
    expect(await takeLaunchCapture()).toEqual({ text: '', lost: true });

    vi.useFakeTimers();
    window.history.replaceState(null, '', '/mindspace/?capture=shared');
    readLaunchCapture(windowWithWorker(null, false));
    const waiting = takeLaunchCapture();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await waiting).toEqual({ text: '', lost: true });
    vi.useRealTimers();

    window.history.replaceState(null, '', '/mindspace/?capture=shared');
    readLaunchCapture({
      location: window.location,
      history: window.history,
      navigator: {},
    } as unknown as Window);
    expect(await takeLaunchCapture()).toEqual({ text: '', lost: true });
  });

  it('never reads words from the address, but still clears an older install’s from it', () => {
    window.history.replaceState(null, '', '/mindspace/?title=Rent&text=Planted+by+a+link');
    readLaunchCapture();
    expect(window.location.search).toBe('');
    expect(takeLaunchCapture()).toBeNull();
  });

  it('leaves ordinary launches alone', () => {
    window.history.replaceState(null, '', '/mindspace/?keep=1');
    readLaunchCapture();
    expect(window.location.search).toBe('?keep=1');
    expect(takeLaunchCapture()).toBeNull();
  });

  it('works even if the address can’t be changed, and can be forgotten', async () => {
    window.history.replaceState(null, '', '/mindspace/?capture=1');
    const win = {
      location: window.location,
      navigator: window.navigator,
      history: {
        state: null,
        replaceState: () => {
          throw new Error('refused');
        },
      },
    } as unknown as Window;
    readLaunchCapture(win);
    expect(await takeLaunchCapture()).toEqual({ text: '' });
    readLaunchCapture(win);
    discardLaunchCapture();
    expect(takeLaunchCapture()).toBeNull();
  });
});
