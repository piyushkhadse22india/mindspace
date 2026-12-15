import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../data/db';
import { hasVoiceConsent } from '../../data/settings';
import type { Recognition } from '../../lib/speech';
import { UnloadScreen } from './UnloadScreen';

class FakeRecognition implements Recognition {
  static instance: FakeRecognition | undefined;
  continuous = false;
  interimResults = false;
  lang = '';
  onresult: Recognition['onresult'] = null;
  onerror: Recognition['onerror'] = null;
  onend: Recognition['onend'] = null;
  onstart: Recognition['onstart'] = null;
  constructor() {
    FakeRecognition.instance = this;
  }
  start() {
    this.onstart?.();
  }
  stop() {
    this.onend?.();
  }
  abort() {}
  say(text: string, isFinal: boolean) {
    act(() => {
      this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: text } }] });
    });
  }
}

function recognition(): FakeRecognition {
  if (!FakeRecognition.instance) throw new Error('Recognition not started');
  return FakeRecognition.instance;
}

describe('UnloadScreen: voice', () => {
  beforeEach(() => {
    FakeRecognition.instance = undefined;
    vi.stubGlobal('SpeechRecognition', FakeRecognition);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for informed consent once, then dictates into the box', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<UnloadScreen onSaved={onSaved} />);

    await user.click(await screen.findByRole('button', { name: 'Speak' }));
    expect(screen.getByRole('heading', { name: 'Before you speak' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use voice' }));

    const stop = await screen.findByRole('button', { name: 'Stop voice' });
    expect(stop).toHaveAttribute('aria-pressed', 'true');
    expect(await hasVoiceConsent()).toBe(true);

    recognition().say('worried about', false);
    expect(screen.getByText('Hearing: worried about')).toBeInTheDocument();
    recognition().say('worried about rent', true);
    expect(screen.getByRole('textbox')).toHaveValue('worried about rent');

    await user.click(stop);
    expect(screen.getByRole('button', { name: 'Speak' })).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect((await db.dumps.toArray())[0]?.source).toBe('voice');
  });

  it('lets people decline voice and keep typing', async () => {
    const user = userEvent.setup();
    render(<UnloadScreen onSaved={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Speak' }));
    await user.click(screen.getByRole('button', { name: 'I’ll type' }));
    expect(screen.queryByRole('heading', { name: 'Before you speak' })).toBeNull();
    expect(FakeRecognition.instance).toBeUndefined();
    expect(await hasVoiceConsent()).toBe(false);
  });

  it('explains a blocked microphone without losing text', async () => {
    const user = userEvent.setup();
    render(<UnloadScreen onSaved={vi.fn()} />);
    await user.type(await screen.findByRole('textbox'), 'typed first');
    await user.click(screen.getByRole('button', { name: 'Speak' }));
    await user.click(screen.getByRole('button', { name: 'Use voice' }));
    await screen.findByRole('button', { name: 'Stop voice' });
    act(() => {
      recognition().onerror?.({ error: 'not-allowed' });
      recognition().onend?.();
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Microphone access is off/);
    expect(screen.getByRole('textbox')).toHaveValue('typed first');
  });

  it('marks a dump as mixed when typed and spoken', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<UnloadScreen onSaved={onSaved} />);
    await user.type(await screen.findByRole('textbox'), 'typed');
    await user.click(screen.getByRole('button', { name: 'Speak' }));
    await user.click(screen.getByRole('button', { name: 'Use voice' }));
    await screen.findByRole('button', { name: 'Stop voice' });
    recognition().say('spoken', true);
    expect(screen.getByRole('textbox')).toHaveValue('typed spoken');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect((await db.dumps.toArray())[0]?.source).toBe('mixed');
  });
});

describe('UnloadScreen: failures', () => {
  it('keeps the text and says so when saving fails', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<UnloadScreen onSaved={onSaved} />);
    await user.type(await screen.findByRole('textbox'), 'important');
    vi.spyOn(db.dumps, 'add').mockRejectedValueOnce(new Error('disk full'));
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t save/);
    expect(screen.getByRole('textbox')).toHaveValue('important');
    expect(screen.getByRole('button', { name: 'Put it down' })).toBeEnabled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('warns when close to the length limit', async () => {
    const user = userEvent.setup();
    render(<UnloadScreen onSaved={vi.fn()} />);
    const box = await screen.findByRole('textbox');
    await user.click(box);
    await user.paste('a'.repeat(19_000));
    expect(screen.getByText('1000 characters left in this one.')).toBeInTheDocument();
  });

  it('saves the draft at once when the app is hidden', async () => {
    const user = userEvent.setup();
    render(<UnloadScreen onSaved={vi.fn()} />);
    await user.type(await screen.findByRole('textbox'), 'late night');
    window.dispatchEvent(new Event('pagehide'));
    await waitFor(async () => {
      expect((await db.drafts.get('current'))?.text).toBe('late night');
    });
  });
});
