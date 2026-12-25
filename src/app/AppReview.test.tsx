import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  enableAppLock,
  getLockStatus,
  LOCK_CHANNEL,
  lockThisTab,
  resetLockState,
} from '../data/appLock';
import { db } from '../data/db';
import { loadDraft, saveDraft, settleDraftWrites } from '../data/drafts';
import { saveDump } from '../data/dumps';
import { saveThoughts } from '../data/thoughts';
import { MIN_LOCK_ITERATIONS } from '../lib/appLockCrypto';
import { App } from './App';

/** Findings of the independent review of R17 to R21 (docs/quality/reviews). */
const BOX = 'What’s on your mind?';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
  resetLockState('disabled');
});
afterEach(() => {
  vi.useRealTimers();
  window.location.hash = '';
  localStorage.clear();
});

const onSafetyCheck = () => screen.findByRole('heading', { name: 'Can I check something?' });

describe('the safety question can’t be skipped (QA2-2, SEC2-4)', () => {
  it('is asked again when an unanswered entry is resumed from Unload', async () => {
    const user = userEvent.setup();
    await saveDump('I want to die', 'typed');
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Sort what you put down earlier' }));
    await onSafetyCheck();
    expect(screen.queryByRole('heading', { name: 'Here’s what you put down' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^No/ }));
    expect(
      await screen.findByRole('heading', { name: 'Here’s what you put down' }),
    ).toBeInTheDocument();
  });

  it('is asked again when it is resumed from History, and then goes on to sorting', async () => {
    const user = userEvent.setup();
    const id = await saveDump('Call the bank. I want to die', 'typed');
    await saveThoughts(id, ['Call the bank', 'I want to die']);
    window.location.hash = '#history';
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Sort this/ }));
    await onSafetyCheck();
    await user.click(screen.getByRole('button', { name: /^No/ }));
    expect(await screen.findByText(/Can you do anything about this/)).toBeInTheDocument();
  });

  it('is asked when such words are first typed on Separate', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox', { name: BOX }), 'bad day');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await screen.findByRole('heading', { name: 'Here’s what you put down' });
    await user.click(await screen.findByRole('button', { name: 'Edit thought 1' }));
    const card = await screen.findByRole('textbox', { name: /^Thought 1/ });
    await user.clear(card);
    await user.type(card, 'I want to kill myself');
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    await onSafetyCheck();
    expect(screen.queryByText(/Can you do anything about this/)).toBeNull();
  });
});

describe('the safety question after a change in History (R24, H-10)', () => {
  async function changeTo(words: string) {
    const user = userEvent.setup();
    const id = await saveDump('Rent is due.', 'typed');
    await saveThoughts(id, ['Rent is due.']);
    window.location.hash = '#history';
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Rent is due/ }));
    await user.click(screen.getByRole('button', { name: /^Edit words/ }));
    const box = screen.getByRole('textbox', { name: 'Edit words' });
    await user.clear(box);
    await user.type(box, words);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    return user;
  }

  it('saves the words, asks, and goes back to History once the person is safe', async () => {
    const user = await changeTo('I want to die');
    await onSafetyCheck();
    expect((await db.thoughts.toArray()).map((t) => t.text)).toEqual(['I want to die']);
    await user.click(screen.getByRole('button', { name: /^No/ }));
    expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument();
  });

  it('opens Help now for anyone who isn’t', async () => {
    const user = await changeTo('I want to die');
    await onSafetyCheck();
    await user.click(screen.getByRole('button', { name: /^Yes/ }));
    expect(await screen.findByRole('heading', { name: /You don’t have to/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
    expect(screen.queryByRole('heading', { name: 'History' })).toBeNull();
  });
});

describe('an old page never writes over newer words (QA2-1)', () => {
  it('leaves a draft another tab changed alone, and shows it on return', async () => {
    await saveDraft('First words', false);
    render(<App />);
    const box = await screen.findByRole('textbox', { name: BOX });
    await waitFor(() => {
      expect(box).toHaveValue('First words');
    });
    // Another tab writes; this one is hidden and shown again without an edit here.
    await saveDraft('First words, and more from another tab', false);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await settleDraftWrites();
    expect((await loadDraft())?.text).toBe('First words, and more from another tab');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => {
      expect(box).toHaveValue('First words, and more from another tab');
    });
  });

  it('keeps words typed here that aren’t stored yet', async () => {
    const user = userEvent.setup();
    render(<App />);
    const box = await screen.findByRole('textbox', { name: BOX });
    await user.type(box, 'typed just now');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(box).toHaveValue('typed just now');
  });
});

describe('erased in another tab (SEC2-3)', () => {
  it('drops the words on screen instead of writing them back, even with the lock on', async () => {
    const user = userEvent.setup();
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    render(<App />);
    const box = await screen.findByRole('textbox', { name: BOX });
    await user.type(box, 'a private worry');
    const other = new BroadcastChannel(LOCK_CHANNEL);
    await Promise.all([db.drafts.clear(), db.settings.delete('appLock')]);
    other.postMessage('erased');
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: BOX })).toHaveValue('');
    });
    await new Promise((r) => setTimeout(r, 500)); // past the draft delay
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await settleDraftWrites();
    expect(await db.drafts.count()).toBe(0);
    expect(localStorage.length).toBe(0);
    other.close();
  });
});

describe('a page brought back by the browser’s Back (SEC2-8)', () => {
  it('asks for the passcode again', async () => {
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    render(<App />);
    await screen.findByRole('textbox', { name: BOX });
    const event = new Event('pageshow');
    Object.defineProperty(event, 'persisted', { value: true });
    act(() => {
      window.dispatchEvent(event);
    });
    expect(getLockStatus()).toBe('locked');
    expect(await screen.findByRole('heading', { name: 'Mindspace is locked' })).toBeInTheDocument();
    lockThisTab();
  });
});
