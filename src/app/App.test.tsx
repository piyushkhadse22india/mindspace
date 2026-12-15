import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { db } from '../data/db';
import { saveDraft } from '../data/drafts';
import { App } from './App';

describe('App: unload flow', () => {
  it('saves a dump and closes deliberately', async () => {
    const user = userEvent.setup();
    render(<App />);
    const box = await screen.findByRole('textbox', { name: /what’s on your mind/i });
    const save = screen.getByRole('button', { name: 'Put it down' });
    expect(save).toBeDisabled();

    await user.type(box, 'Presentation on Monday');
    await user.click(save);

    expect(await screen.findByRole('heading', { name: 'Saved.' })).toHaveFocus();
    expect(screen.getByText('You don’t need to hold this right now.')).toBeInTheDocument();
    const dumps = await db.dumps.toArray();
    expect(dumps).toHaveLength(1);
    expect(dumps[0]).toMatchObject({ text: 'Presentation on Monday', source: 'typed' });

    await user.click(screen.getByRole('button', { name: 'Put something else down' }));
    expect(await screen.findByRole('textbox')).toHaveValue('');
  });

  it('restores an unsent draft', async () => {
    await saveDraft('half-written worry', false);
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('half-written worry');
    });
  });

  it('renders typed markup as text, never as HTML', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await user.type(await screen.findByRole('textbox'), '<b>bold</b>');
    expect(container.querySelector('b')).toBeNull();
  });

  it('hides the voice button where speech recognition is unsupported', async () => {
    render(<App />);
    await screen.findByRole('textbox');
    expect(screen.queryByRole('button', { name: 'Speak' })).toBeNull();
  });
});

describe('App: Help now', () => {
  it('is reachable from the first screen and lists human support', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Help now' }));

    expect(
      screen.getByRole('heading', { name: 'You don’t have to handle this alone' }),
    ).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Call 14416' })).toHaveAttribute('href', 'tel:14416');
    expect(screen.getByRole('link', { name: 'Call 112' })).toHaveAttribute('href', 'tel:112');
    expect(screen.getByText('1-800-891-4416')).toBeInTheDocument();
    expect(window.location.hash).toBe('#help');

    await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('opens directly from a #help link', () => {
    window.location.hash = '#help';
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/handle this alone/);
  });

  it('keeps what was typed when opening and closing help', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'keep this');
    await user.click(screen.getByRole('button', { name: 'Help now' }));
    await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('keep this');
    });
  });
});
