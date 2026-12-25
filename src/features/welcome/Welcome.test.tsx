import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { hasBeenWelcomed } from './welcomed';

beforeEach(async () => {
  await db.settings.delete('welcomed');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('first-run welcome', () => {
  it('shows once, then Start opens the unload screen and is remembered', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    const heading = await screen.findByRole('heading', { name: 'Put down what’s on your mind.' });
    // With the app lock gate in front, the welcome mounts a render later; focus follows its mount.
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Stays on this device. No account.',
      'Help now is always at the top.',
    ]);
    expect(screen.getByRole('button', { name: 'Say hello to your companion' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(
      await screen.findByRole('heading', { name: 'What’s on your mind?' }),
    ).toBeInTheDocument();
    expect(await hasBeenWelcomed()).toBe(true);

    unmount();
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'What’s on your mind?' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Put down what’s on your mind.' })).toBeNull();
  });

  it('never blocks Help now', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: 'Put down what’s on your mind.' });
    await user.click(screen.getByRole('button', { name: 'Help now' }));
    expect(screen.getByRole('link', { name: 'Call 14416' })).toBeInTheDocument();
  });

  it('is skipped for people who already have unloads', async () => {
    await saveDump('From before the welcome screen existed', 'typed');
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'What’s on your mind?' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: 'Put down what’s on your mind.' })).toBeNull();
  });
});
