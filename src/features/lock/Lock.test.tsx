import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { enableAppLock, getLockStatus, lockNow } from '../../data/appLock';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { isSealed, MIN_LOCK_ITERATIONS } from '../../lib/appLockCrypto';
import { retryDelayMs } from './LockScreen';

const PASS = 'correct horse';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

async function lockedApp() {
  await saveDump('A private worry about money', 'typed');
  await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
  lockNow();
  render(<App />);
  return screen.findByRole('heading', { name: 'Mindspace is locked' });
}

describe('retryDelayMs', () => {
  it('never locks out, only pauses after three misses, capped at 30 s', () => {
    expect([0, 1, 2].map(retryDelayMs)).toEqual([0, 0, 0]);
    expect([3, 4, 5, 20].map(retryDelayMs)).toEqual([1000, 2000, 4000, 30_000]);
  });
});

describe('Lock screen', () => {
  it('hides everything private, on every view but Help now', async () => {
    expect(await lockedApp()).toHaveFocus();
    expect(screen.queryByRole('textbox', { name: /what’s on your mind/i })).toBeNull();
    // UX-9: no dead History tap while locked; the #history link still shows only the lock.
    expect(screen.queryByRole('button', { name: 'History' })).toBeNull();
    act(() => {
      window.location.hash = '#history';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('heading', { name: 'Mindspace is locked' })).toBeInTheDocument();
    expect(screen.queryByText('A private worry about money')).toBeNull();
  });

  it('opens Help now without unlocking, from the header and the lock screen', async () => {
    const user = userEvent.setup();
    await lockedApp();
    await user.click(screen.getByRole('button', { name: /Need help now/ }));
    expect(screen.getByRole('link', { name: 'Call 14416' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
    expect(await screen.findByRole('heading', { name: 'Mindspace is locked' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Help now' }));
    expect(screen.getByRole('link', { name: 'Call 14416' })).toBeInTheDocument();
  });

  it('says plainly when the passcode is wrong, pauses after three misses, then unlocks', async () => {
    const user = userEvent.setup();
    await lockedApp();
    const field = screen.getByLabelText('Passcode');
    for (let i = 0; i < 2; i++) {
      await user.type(field, 'wrong passcode{enter}');
      expect(await screen.findByRole('alert')).toHaveTextContent('That passcode isn’t right.');
    }
    await user.type(field, 'wrong passcode{enter}');
    expect(await screen.findByText(/try again in 1 second\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();
    await waitFor(
      () => {
        expect(screen.getByLabelText('Passcode')).toBeEnabled();
      },
      { timeout: 3000 },
    );
    await user.type(screen.getByLabelText('Passcode'), PASS);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Unlock' })).toBeEnabled();
    });
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(
      await screen.findByRole('textbox', { name: /what’s on your mind/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByText('A private worry about money')).toBeInTheDocument();
  });

  it('can erase everything after two confirmations when the passcode is forgotten', async () => {
    const user = userEvent.setup();
    await lockedApp();
    await user.click(screen.getByRole('button', { name: 'Forgot your passcode?' }));
    await user.click(screen.getByRole('button', { name: 'Keep trying' }));
    await user.click(screen.getByRole('button', { name: 'Forgot your passcode?' }));
    await user.click(screen.getByRole('button', { name: 'Erase everything and start over' }));
    await user.click(screen.getByRole('button', { name: 'Yes, erase everything' }));
    // Erasing everything is a fresh start, so the first-run welcome shows again.
    await user.click(await screen.findByRole('button', { name: 'Start' }));
    expect(
      await screen.findByRole('textbox', { name: /what’s on your mind/i }),
    ).toBeInTheDocument();
    expect(await db.dumps.count()).toBe(0);
    expect(getLockStatus()).toBe('disabled');
  });
});

describe('Lock screen: words and focus (QA-6, UX-23, A11Y-2)', () => {
  it('says the safety plan stays when erasing, and never says "unload"', async () => {
    const user = userEvent.setup();
    await lockedApp();
    await user.click(screen.getByRole('button', { name: 'Forgot your passcode?' }));
    await user.click(screen.getByRole('button', { name: 'Erase everything and start over' }));
    const confirm = screen.getByRole('group', { name: 'Confirm erase everything' });
    expect(confirm).toHaveTextContent('Your safety plan stays');
    expect(confirm).toHaveTextContent('every entry');
    expect(screen.getByRole('main')).not.toHaveTextContent(/unload/i);
  });

  it('moves focus through the forgot panel and back, never to the page', async () => {
    const user = userEvent.setup();
    await lockedApp();
    await user.click(screen.getByRole('button', { name: 'Forgot your passcode?' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'If you’ve forgotten it' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Keep trying' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Forgot your passcode?' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Forgot your passcode?' }));
    await user.click(screen.getByRole('button', { name: 'Erase everything and start over' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Forgot your passcode?' })).toHaveFocus();
    });
  });

  it('puts focus back in the passcode field after a wrong passcode', async () => {
    const user = userEvent.setup();
    await lockedApp();
    await user.type(screen.getByLabelText('Passcode'), 'wrong passcode');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That passcode isn’t right.');
    await waitFor(() => {
      expect(screen.getByLabelText('Passcode')).toHaveFocus();
    });
  });
});

describe('App lock settings', () => {
  async function openData(user: ReturnType<typeof userEvent.setup>) {
    window.location.hash = '#data';
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^App lock (On|Off)$/ }));
  }

  it('turns on with a confirmed passcode of 6+ characters and encrypts what is saved', async () => {
    const user = userEvent.setup();
    await saveDump('Something private', 'typed');
    await openData(user);
    const turnOn = screen.getByRole('button', { name: 'Turn on app lock' });
    await user.type(screen.getByLabelText('New passcode'), '12345');
    await user.type(screen.getByLabelText('Type the new passcode again'), '12345');
    expect(turnOn).toBeDisabled();
    await user.type(screen.getByLabelText('New passcode'), '6');
    expect(screen.getByText('The passcodes don’t match.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Type the new passcode again'), '6');
    await user.click(turnOn);
    expect(
      await screen.findByText(/^App lock is on\. You’ll need/, {}, { timeout: 20_000 }),
    ).toBeInTheDocument();
    expect(isSealed((await db.dumps.toArray())[0]?.text ?? '')).toBe(true);
  }, 30_000);

  it('locks now, changes the passcode and turns off', async () => {
    const user = userEvent.setup();
    await saveDump('Something private', 'typed');
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    await openData(user);

    await user.click(screen.getByRole('button', { name: 'Change passcode' }));
    await user.type(screen.getByLabelText('Current passcode'), 'not it');
    await user.type(screen.getByLabelText('New passcode'), 'brand new code');
    await user.type(screen.getByLabelText('Type the new passcode again'), 'brand new code');
    await user.click(screen.getByRole('button', { name: 'Save new passcode' }));
    expect(
      await screen.findByText('That passcode isn’t right.', {}, { timeout: 20_000 }),
    ).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Current passcode'));
    await user.type(screen.getByLabelText('Current passcode'), PASS);
    await user.click(screen.getByRole('button', { name: 'Save new passcode' }));
    expect(
      await screen.findByText('Passcode changed.', {}, { timeout: 20_000 }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Turn off app lock' }));
    await user.type(screen.getByLabelText('Current passcode'), 'brand new code');
    await user.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(
      await screen.findByText(/^App lock is off/, {}, { timeout: 20_000 }),
    ).toBeInTheDocument();
    expect((await db.dumps.toArray())[0]?.text).toBe('Something private');
  }, 60_000);

  it('links the mismatch error, and moves focus into and out of the forms (A11Y-2, A11Y-7)', async () => {
    const user = userEvent.setup();
    await openData(user);
    const again = screen.getByLabelText('Type the new passcode again');
    await user.type(screen.getByLabelText('New passcode'), 'correct horse');
    await user.type(again, 'correct');
    expect(again).toHaveAttribute('aria-invalid', 'true');
    expect(again).toHaveAccessibleDescription('The passcodes don’t match.');

    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    await user.click(await screen.findByRole('button', { name: 'Change passcode' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Current passcode')).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Change passcode' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Turn off app lock' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Current passcode')).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Turn off app lock' })).toHaveFocus();
    });
  });

  it('Lock now shows the lock screen', async () => {
    const user = userEvent.setup();
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    await openData(user);
    await user.click(screen.getByRole('button', { name: 'Lock now' }));
    expect(await screen.findByRole('heading', { name: 'Mindspace is locked' })).toBeInTheDocument();
  });
});

describe('auto-lock', () => {
  function setVisibility(state: 'hidden' | 'visible') {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }

  afterEach(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  it('locks after more than 5 minutes away, not after a short switch', async () => {
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    render(<App />);
    await screen.findByRole('textbox', { name: /what’s on your mind/i });

    setVisibility('hidden');
    vi.setSystemTime(new Date(2026, 11, 16, 12, 4));
    setVisibility('visible');
    expect(screen.queryByRole('heading', { name: 'Mindspace is locked' })).toBeNull();

    setVisibility('hidden');
    vi.setSystemTime(new Date(2026, 11, 16, 12, 10));
    setVisibility('visible');
    expect(await screen.findByRole('heading', { name: 'Mindspace is locked' })).toBeInTheDocument();
  });
});
