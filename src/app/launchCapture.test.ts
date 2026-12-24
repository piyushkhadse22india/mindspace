import { afterEach, describe, expect, it } from 'vitest';
import { readLaunchCapture, setLaunchCapture, takeLaunchCapture } from './launchCapture';

afterEach(() => {
  setLaunchCapture(null);
  window.history.replaceState(null, '', '/');
});

describe('launch capture (ADR 0013)', () => {
  it('reads shared text once and removes it from the address at once', () => {
    window.history.replaceState({ kept: true }, '', '/mindspace/?title=Rent&text=Rent+is+due#data');
    readLaunchCapture();
    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/mindspace/');
    expect(window.location.hash).toBe('#data');
    expect(window.history.state).toEqual({ kept: true });
    expect(takeLaunchCapture()).toEqual({ text: 'Rent is due' });
    expect(takeLaunchCapture()).toBeNull();
  });

  it('leaves ordinary launches alone', () => {
    window.history.replaceState(null, '', '/mindspace/?keep=1');
    readLaunchCapture();
    expect(window.location.search).toBe('?keep=1');
    expect(takeLaunchCapture()).toBeNull();
  });

  it('keeps the words in memory even if the address can’t be changed', () => {
    window.history.replaceState(null, '', '/mindspace/?text=hello');
    const win = {
      location: window.location,
      history: {
        state: null,
        replaceState: () => {
          throw new Error('refused');
        },
      },
    } as unknown as Window;
    readLaunchCapture(win);
    expect(takeLaunchCapture()).toEqual({ text: 'hello' });
  });
});
