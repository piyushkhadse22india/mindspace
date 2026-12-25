import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { resetLockState } from '../../data/appLock';
import { db } from '../../data/db';
import { clearCompanionName, getCompanionName, setCompanionName } from '../../data/settings';
import { UnloadScreen } from '../unload/UnloadScreen';
import { WelcomeScreen } from '../welcome/WelcomeScreen';
import { DataScreen } from './DataScreen';

// Name your companion (roadmap F5).
beforeEach(() => {
  resetLockState('disabled');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('companion name storage', () => {
  it('saves a tidied valid name, refuses an invalid one and clears', async () => {
    expect(await getCompanionName()).toBeNull();
    expect(await setCompanionName('  Old   Owl ')).toBe('Old Owl');
    expect(await getCompanionName()).toBe('Old Owl');
    await expect(setCompanionName('R2D2')).rejects.toThrow(/characters/);
    expect(await getCompanionName()).toBe('Old Owl');
    await clearCompanionName();
    expect(await getCompanionName()).toBeNull();
  });

  it('ignores a damaged stored value', async () => {
    await db.settings.put({ key: 'companionName', value: '<script>' });
    expect(await getCompanionName()).toBeNull();
    await db.settings.put({ key: 'companionName', value: 7 });
    expect(await getCompanionName()).toBeNull();
  });
});

describe('Your data: Your companion', () => {
  it('validates, saves and announces the result, then clears with focus kept', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    await user.click(await screen.findByRole('button', { name: 'Your companion No name' }));
    const field = screen.getByRole('textbox', { name: 'Companion’s name' });
    await waitFor(() => {
      expect(field).toBeEnabled();
    });
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();

    await user.type(field, 'Pebble 2');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(/Letters, spaces and hyphens only, please\./);
    expect(await getCompanionName()).toBeNull();

    await user.clear(field);
    await user.type(field, 'x'.repeat(21));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(field).toHaveAccessibleDescription(/Up to 20 letters, please\./);

    await user.clear(field);
    expect(field).not.toHaveAttribute('aria-invalid');
    await user.type(field, 'Pebble{Enter}');
    const status = await screen.findByText('Saved. Pebble will say hello when you open Mindspace.');
    expect(status).toHaveAttribute('role', 'status');
    expect(await getCompanionName()).toBe('Pebble');

    const clear = screen.getByRole('button', { name: 'Clear' });
    await user.click(clear);
    expect(
      await screen.findByText('Name cleared. Your companion will greet you as before.'),
    ).toBeInTheDocument();
    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
    expect(await getCompanionName()).toBeNull();
  });

  it('keeps focus on Save while saving, and announces the same mistake each time', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    await user.click(screen.getByRole('button', { name: /^Your companion/ }));
    const field = screen.getByRole('textbox', { name: 'Companion’s name' });
    await waitFor(() => {
      expect(field).toBeEnabled();
    });
    expect(field).toHaveAccessibleDescription(
      'This is the face that greets you. Name it if you like (up to 20 letters).',
    );
    const save = screen.getByRole('button', { name: 'Save' });
    save.focus();
    await user.keyboard('{Enter}');
    const first = screen.getByText('Type a name first, or leave it without one.');
    await user.keyboard('{Enter}');
    expect(screen.getByText('Type a name first, or leave it without one.')).not.toBe(first);

    await user.type(field, 'Pebble');
    save.focus();
    await user.keyboard('{Enter}');
    expect(save).toHaveFocus();
    await screen.findByText(/^Saved\. Pebble/);
    expect(save).toHaveFocus();
    expect(save).not.toHaveAttribute('aria-disabled');
    // The face in the card answers to its new name.
    expect(await screen.findByRole('button', { name: 'Say hello to Pebble' })).toBeInTheDocument();
  });

  it('shows the saved name when it opens', async () => {
    const user = userEvent.setup();
    await setCompanionName('Mo');
    render(<DataScreen />);
    await user.click(await screen.findByRole('button', { name: 'Your companion Mo' }));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Companion’s name' })).toHaveValue('Mo');
    });
    expect(screen.getByRole('button', { name: 'Clear' })).toBeEnabled();
  });
});

describe('greetings', () => {
  it('Unload is unchanged without a name', async () => {
    render(<UnloadScreen onSaved={vi.fn()} />);
    const heading = screen.getByRole('heading', { level: 1 });
    await screen.findByRole('textbox');
    expect(heading).toHaveTextContent(/^What’s on your mind\?$/);
  });

  it('Unload says hello by name, by day and at night, with the box’s label unchanged', async () => {
    await setCompanionName('Pebble');
    const { unmount } = render(<UnloadScreen onSaved={vi.fn()} />);
    expect(
      await screen.findByRole('heading', { name: 'Hey, it’s Pebble. What’s on your mind?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'What’s on your mind?' })).toBeInTheDocument();
    unmount();

    render(<UnloadScreen onSaved={vi.fn()} night />);
    expect(
      await screen.findByRole('heading', { name: 'Pebble’s here. Still up? What’s on your mind?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Still up? What’s on your mind?' }),
    ).toBeInTheDocument();
  });

  it('Welcome says hello by name, and is unchanged without one', async () => {
    const { unmount } = render(<WelcomeScreen onStart={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /^Put down what’s on your mind\.$/,
    );
    unmount();
    await setCompanionName('Pebble');
    render(<WelcomeScreen onStart={vi.fn()} />);
    expect(
      await screen.findByRole('heading', { name: 'Hi, I’m Pebble. Put down what’s on your mind.' }),
    ).toBeInTheDocument();
  });

  it('never appears on Help now or the safety check', async () => {
    const user = userEvent.setup();
    await setCompanionName('Pebble');
    render(<App />);
    await screen.findByRole('heading', { name: /Hey, it’s Pebble/ });
    await user.type(screen.getByRole('textbox'), 'I keep thinking about suicide.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await screen.findByRole('heading', { name: 'Can I check something?' });
    expect(document.body).not.toHaveTextContent('Pebble');
    await user.click(screen.getByRole('button', { name: 'Help now' }));
    await screen.findByRole('link', { name: 'Call 14416' });
    expect(document.body).not.toHaveTextContent('Pebble');
  });
});
