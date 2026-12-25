import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { setLaunchCapture } from '../../app/launchCapture';
import { enableAppLock, lockNow, resetLockState, unlock } from '../../data/appLock';
import { db } from '../../data/db';
import { MAX_DUMP_LENGTH } from '../../domain/dump';
import { DRAFT_FALLBACK_KEY, saveDraft, settleDraftWrites } from '../../data/drafts';
import { MIN_LOCK_ITERATIONS } from '../../lib/appLockCrypto';
import { UnloadScreen } from './UnloadScreen';

// Quick capture (roadmap F4, ADR 0013): shared words land in the box, never saved as an entry.
const PASS = 'correct horse';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
  setLaunchCapture(null);
  localStorage.clear();
});

async function draftText(): Promise<string | undefined> {
  await settleDraftWrites();
  return (await db.drafts.get('current'))?.text;
}

describe('quick capture on the Unload screen', () => {
  beforeEach(() => {
    resetLockState('disabled');
  });

  it('adds shared words below the draft, puts the cursor after them and says so, unsaved', async () => {
    await saveDraft('Already here', false);
    setLaunchCapture({ text: 'Shared from another app' });
    const onSaved = vi.fn();
    render(<UnloadScreen onSaved={onSaved} />);

    const box = screen.getByRole('textbox', { name: 'What’s on your mind?' });
    await waitFor(() => {
      expect(box).toHaveValue('Already here\n\nShared from another app');
    });
    await waitFor(() => {
      expect(box).toHaveFocus();
    });
    const end = (box as HTMLTextAreaElement).value.length;
    expect((box as HTMLTextAreaElement).selectionStart).toBe(end);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Shared text is in the box. Add to it if you like, then put it down.',
    );
    // It is a draft, not an entry: nothing is saved until Put it down.
    expect(onSaved).not.toHaveBeenCalled();
    expect(await db.dumps.count()).toBe(0);
    await waitFor(async () => {
      expect(await draftText()).toBe('Already here\n\nShared from another app');
    });
  });

  it('says so when not all of the shared words fit below a long draft', async () => {
    await saveDraft('a'.repeat(MAX_DUMP_LENGTH - 5), false);
    setLaunchCapture({ text: 'Too long to fit' });
    render(<UnloadScreen onSaved={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText(/^Not all of the shared text fits/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Shared text is in the box/)).toBeNull();
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toHaveLength(MAX_DUMP_LENGTH);
  });

  it('takes shared words out again in one tap, and offers that only until something is typed', async () => {
    const user = userEvent.setup();
    await saveDraft('Already here', false);
    setLaunchCapture({ text: 'Not mine at all' });
    const { unmount } = render(<UnloadScreen onSaved={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Take it out' }));
    const box = screen.getByRole('textbox');
    expect(box).toHaveValue('Already here');
    expect(box).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Take it out' })).toBeNull();
    unmount();

    setLaunchCapture({ text: 'Shared again' });
    render(<UnloadScreen onSaved={vi.fn()} />);
    await screen.findByRole('button', { name: 'Take it out' });
    await user.type(screen.getByRole('textbox'), '!');
    expect(screen.queryByRole('button', { name: 'Take it out' })).toBeNull();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('never adds the same words twice', async () => {
    await saveDraft('Already here\n\nSame words', false);
    setLaunchCapture({ text: 'Same words' });
    render(<UnloadScreen onSaved={vi.fn()} />);
    await screen.findByText(/^Shared text is in the box/);
    expect(screen.getByRole('textbox')).toHaveValue('Already here\n\nSame words');
    expect(screen.queryByRole('button', { name: 'Take it out' })).toBeNull();
  });

  it('says so when the shared words didn’t arrive, or were cut before they got here', async () => {
    setLaunchCapture({ text: '', lost: true });
    const { unmount } = render(<UnloadScreen onSaved={vi.fn()} />);
    expect(await screen.findByText(/didn’t arrive. Please share it again/)).toBeInTheDocument();
    unmount();
    setLaunchCapture({ text: 'The first part', truncated: true });
    render(<UnloadScreen onSaved={vi.fn()} />);
    expect(await screen.findByText(/^Not all of the shared text fits/)).toBeInTheDocument();
  });

  it('is used once: another visit to Unload doesn’t add it again', async () => {
    setLaunchCapture({ text: 'Once only' });
    const { unmount } = render(<UnloadScreen onSaved={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('Once only');
    });
    unmount();
    render(<UnloadScreen onSaved={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('Once only');
    });
  });

  it('the shortcut alone opens with the cursor in the box and no note', async () => {
    setLaunchCapture({ text: '' });
    render(<UnloadScreen onSaved={vi.fn()} />);
    const box = screen.getByRole('textbox');
    await waitFor(() => {
      expect(box).toHaveFocus();
    });
    expect(box).toHaveValue('');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('shows shared markup as text, never as HTML', async () => {
    setLaunchCapture({ text: '<img src=x onerror="alert(1)">' });
    const { container } = render(<UnloadScreen onSaved={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('<img src=x onerror="alert(1)">');
    });
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('quick capture while the app is locked', () => {
  it('holds shared words in memory until unlock, then stores them sealed', async () => {
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    lockNow();
    setLaunchCapture({ text: 'A secret shared worry' });
    render(<App />);
    await screen.findByRole('heading', { name: 'Mindspace is locked' });
    expect(screen.queryByText(/secret shared worry/)).toBeNull();
    // Nothing written while locked: not to IndexedDB, not to the page-close copy.
    expect(await db.drafts.count()).toBe(0);
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();

    await act(async () => {
      await unlock(PASS);
    });
    const box = await screen.findByRole('textbox', { name: 'What’s on your mind?' });
    await waitFor(() => {
      expect(box).toHaveValue('A secret shared worry');
    });
    await waitFor(async () => {
      expect(await draftText()).toMatch(/^enc1:/);
    });
    expect(await draftText()).not.toContain('secret');
    expect(localStorage.getItem(DRAFT_FALLBACK_KEY)).toBeNull();
    expect(await db.dumps.count()).toBe(0);
  });

  it('Help now from the lock screen doesn’t use it up', async () => {
    const user = userEvent.setup();
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    lockNow();
    setLaunchCapture({ text: 'Kept for later' });
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Need help now/ }));
    await user.click(await screen.findByRole('button', { name: 'Back to Mindspace' }));
    await screen.findByRole('heading', { name: 'Mindspace is locked' });
    await act(async () => {
      await unlock(PASS);
    });
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('Kept for later');
    });
  });
});
