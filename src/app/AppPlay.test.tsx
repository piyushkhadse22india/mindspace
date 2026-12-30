import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTouchCompanionForTests, TouchCompanion } from '../components/TouchCompanion';
import { setNightSetting } from '../data/settings';
import { markWelcomed } from '../features/welcome/welcomed';
import { App } from './App';

/** Where playing is offered, and where it must never be (R28, H-29). */
const INVITE = 'Play with me for a bit';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const hello = () => screen.findByRole('button', { name: /^Say hello/ });

beforeEach(async () => {
  window.history.replaceState(null, '', '/');
  resetTouchCompanionForTests();
  await setNightSetting('off');
  await markWelcomed();
});
afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

describe('the offer to play', () => {
  it('comes with a touch, goes with writing, and keeps the words', async () => {
    const user = userEvent.setup();
    render(<App />);
    fireEvent.click(await hello());
    expect(button(INVITE)).toBeInTheDocument();
    const box = screen.getByRole('textbox');
    expect(box).toHaveAccessibleDescription(/Put it all down/);
    await user.type(box, 'Rent');
    expect(screen.queryByRole('button', { name: INVITE })).toBeNull();

    fireEvent.click(await hello());
    await user.click(button(INVITE));
    expect(await screen.findByRole('heading', { name: /^Play with/ })).toBeInTheDocument();
    expect(button('Help now')).toBeInTheDocument();
    await user.click(button('Done'));
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('Rent');
    });
  });

  it('goes back to Settings when it was opened there', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/#data');
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Your companion/ }));
    await user.click(button('Play and dress up'));
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  it('isn’t made at night', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 23, 30));
    await setNightSetting('auto');
    render(<App />);
    await screen.findByText(/Still up\?/);
    fireEvent.click(await hello());
    expect(screen.queryByRole('button', { name: INVITE })).toBeNull();
  });

  it('isn’t made at night on Saved either, however it was reached', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 23, 30));
    await setNightSetting('auto');
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'Rent is due.');
    await user.click(button('Put it down'));
    await user.click(await screen.findByRole('button', { name: 'Sort it now instead' }));
    await user.click(await screen.findByRole('button', { name: 'Looks right' }));
    await user.click(await screen.findByRole('button', { name: 'Finish later' }));
    await screen.findByRole('heading', { name: 'Saved.' });
    fireEvent.click(await hello());
    expect(screen.queryByRole('button', { name: INVITE })).toBeNull();
  });

  it('isn’t made beside words that will bring the safety question, or while it is still to come', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    fireEvent.click(await hello());
    const box = screen.getByRole('textbox');
    await user.type(box, 'I want to die');
    fireEvent.click(await hello());
    expect(screen.queryByRole('button', { name: INVITE })).toBeNull();
    await user.click(button('Put it down'));
    await screen.findByRole('heading', { name: 'Can I check something?' });

    // Closed before an answer and opened again: nothing remembered, the question still to come.
    unmount();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/#play');
    render(<App />);
    fireEvent.click(await hello());
    expect(screen.queryByRole('heading', { name: /^Play with/ })).toBeNull();
    expect(screen.queryByRole('button', { name: INVITE })).toBeNull();
    expect(window.location.hash).toBe('');
  });

  it('is read out, even when it smiled on another screen first', async () => {
    resetTouchCompanionForTests();
    const { unmount } = render(<TouchCompanion />);
    fireEvent.click(await hello());
    expect(screen.getByText('Your companion smiles.')).toBeInTheDocument();
    unmount();
    render(<App />);
    fireEvent.click(await hello());
    expect(screen.getByText('Your companion smiles. You can play together.')).toBeInTheDocument();
  });

  it('is gone once the safety question has come up, even by its address', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'I want to die');
    await user.click(button('Put it down'));
    await screen.findByRole('heading', { name: 'Can I check something?' });
    window.location.hash = '#play';
    fireEvent(window, new HashChangeEvent('hashchange'));
    // Not even in the address, or a reload would open it over the question.
    await waitFor(() => {
      expect(window.location.hash).toBe('');
    });
    expect(screen.getByRole('heading', { name: 'Can I check something?' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^Play with/ })).toBeNull();
    window.location.hash = '#data';
    fireEvent(window, new HashChangeEvent('hashchange'));
    await user.click(await screen.findByRole('button', { name: /^Your companion/ }));
    expect(screen.queryByRole('button', { name: 'Play and dress up' })).toBeNull();
  });
});

describe('leaving a sort (H3: always a way out)', () => {
  it('saves what is there and offers the rest again', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'Rent is due. Slides are late.');
    await user.click(button('Put it down'));
    expect(await screen.findByText('Next: two quick questions about each one.')).toBeVisible();
    await user.click(button('Looks right'));
    await user.click(await screen.findByRole('button', { name: 'Finish later' }));
    expect(await screen.findByRole('heading', { name: 'Saved.' })).toBeInTheDocument();
    await user.click(button('Put something else down'));
    await user.click(await screen.findByRole('button', { name: 'Sort what you put down earlier' }));
    expect(await screen.findByRole('heading', { name: 'Thought 1 of 2' })).toBeInTheDocument();
  });
});
