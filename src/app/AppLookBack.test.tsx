import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAppLock, lockThisTab, resetLockState } from '../data/appLock';
import { db } from '../data/db';
import { saveDump } from '../data/dumps';
import { MIN_LOCK_ITERATIONS } from '../lib/appLockCrypto';
import { App } from './App';

/** The way in and out of the look-back (PRD R25). What it says is tested beside its screen. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
  resetLockState('disabled');
});
afterEach(() => {
  vi.useRealTimers();
  window.location.hash = '';
});

const LINK = { name: 'Look back at your week' };
const onLookBack = () => screen.findByRole('heading', { name: 'Your last seven days' });

describe('the look-back: opened by choice, from History only', () => {
  it('is offered once there is something to look back on, and steps aside for a search', async () => {
    const user = userEvent.setup();
    await saveDump('First worry', 'typed');
    await saveDump('Second worry', 'typed');
    window.location.hash = '#history';
    render(<App />);
    await screen.findByRole('heading', { name: 'Today' });
    expect(screen.queryByRole('button', LINK)).toBeNull();

    await saveDump('Third worry', 'typed');
    await screen.findByRole('button', LINK);
    await saveDump('Fourth worry', 'typed');
    await saveDump('Fifth worry', 'typed');
    await user.type(await screen.findByRole('searchbox'), 'third');
    await waitFor(() => {
      expect(screen.queryByRole('button', LINK)).toBeNull();
    });
  });

  it('opens on its own address, under History, and goes back there', async () => {
    const user = userEvent.setup();
    for (const text of ['One worry', 'Two worry', 'Three worry']) await saveDump(text, 'typed');
    window.location.hash = '#history';
    render(<App />);
    await user.click(await screen.findByRole('button', LINK));
    await onLookBack();
    expect(window.location.hash).toBe('#look-back');
    expect(screen.getByRole('button', { name: 'History' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Help now' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to History' }));
    expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument();
  });

  it('waits behind the app lock like everything else private', async () => {
    await saveDump('Something private', 'typed');
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    act(() => {
      lockThisTab();
    });
    window.location.hash = '#look-back';
    render(<App />);
    expect(await screen.findByLabelText(/Passcode/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your last seven days' })).toBeNull();
  });
});
