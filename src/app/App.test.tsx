import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { saveDraft } from '../data/drafts';
import { setUpdateReady } from '../pwa/updates';
import { App } from './App';

/** Focus moves just after the screen appears, so wait for it instead of checking once. */
async function expectFocus(element: HTMLElement) {
  await waitFor(() => {
    expect(element).toHaveFocus();
  });
}

// Fix the clock at midday so these tests never run in night mode (night tests set their own time).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('App: unload flow', () => {
  it('saves a dump, separates it into thoughts, sorts each one and closes', async () => {
    const user = userEvent.setup();
    render(<App />);
    const box = await screen.findByRole('textbox', { name: /what’s on your mind/i });
    const save = screen.getByRole('button', { name: 'Put it down' });
    expect(save).toBeDisabled();

    await user.type(
      box,
      'Presentation on Monday and no slides yet. My friend seems upset with me.',
    );
    await user.click(save);

    // Separate
    await expectFocus(await screen.findByRole('heading', { name: 'Here’s what you put down' }));
    expect(
      await screen.findByText('Presentation on Monday and no slides yet.'),
    ).toBeInTheDocument();
    expect(screen.getByText('My friend seems upset with me.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit thought 2' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Looks right' }));

    // Sort, thought 1: can act, later → Plan
    await expectFocus(await screen.findByRole('heading', { name: 'Thought 1 of 2' }));
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    expect(screen.getByRole('heading', { name: 'Park it for later' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Plan it' }));
    await expectFocus(await screen.findByRole('heading', { name: 'Park it with a time' }));
    await user.click(screen.getByRole('button', { name: 'Skip this step' }));

    // Thought 2: choose another way than suggested
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Manageable' }));
    expect(screen.getByRole('heading', { name: 'Step back and let it rest' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Choose another way' }));
    await user.click(screen.getByRole('button', { name: /Act/ }));
    await user.type(
      await screen.findByRole('textbox', { name: /one small step/ }),
      'Text my friend',
    );
    await user.click(screen.getByRole('button', { name: 'Save my step' }));

    await expectFocus(await screen.findByRole('heading', { name: 'Saved.' }));
    // Only what was done: the plan's step was skipped, so nothing is planned (A11Y3-1).
    const did = screen.getByRole('list', { name: 'What you did' });
    expect(did).toHaveTextContent(/^1 small step$/);
    expect(screen.getByText('1 small step')).toHaveClass('outcome-chip', 'outcome-act');
    await user.click(await screen.findByRole('button', { name: 'Yes' }));
    await expectFocus(await screen.findByText('Thanks. That stays on this device.'));
    await waitFor(async () => {
      expect((await db.dumps.toArray())[0]?.lighter).toBe(true);
    });
    const [dump] = await db.dumps.toArray();
    expect(dump).toMatchObject({ status: 'sorted', source: 'typed' });
    expect((await db.thoughts.toArray()).map((t) => [t.outcome, t.tookSuggestion, t.step])).toEqual(
      [
        ['plan', true, null],
        ['act', false, 'Text my friend'],
      ],
    );

    await user.click(screen.getByRole('button', { name: 'Put something else down' }));
    expect(await screen.findByRole('textbox')).toHaveValue('');
  });

  it('can save without sorting, then resume later from the quiet link', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'Exam results come out on Friday.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await user.click(await screen.findByRole('button', { name: 'Save without sorting' }));
    expect(await screen.findByRole('heading', { name: 'Saved.' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'What you did' })).toBeNull();
    // Only a completed sort asks the question.
    expect(screen.queryByText('Lighter than before?')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Put something else down' }));
    await user.click(await screen.findByRole('button', { name: 'Sort what you put down earlier' }));
    expect(await screen.findByRole('button', { name: 'Edit thought 1' })).toBeInTheDocument();
    expect(screen.getByText('Exam results come out on Friday.')).toBeInTheDocument();
  });

  it('lets people correct the cards: split, join and remove', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(
      await screen.findByRole('textbox'),
      'Rent is due soon. Sleep is bad. Work is hard.',
    );
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await screen.findByRole('button', { name: 'Edit thought 3' });
    // Rows are plain text until one is opened.
    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Edit thought 1' }));
    await user.click(screen.getByRole('button', { name: 'Join with next: thought 1' }));
    const first = screen.getByRole('textbox', { name: 'Thought 1' });
    expect(first).toHaveValue('Rent is due soon. Sleep is bad.');
    expect(first).toHaveFocus();
    expect(screen.getByText('Work is hard.')).toBeInTheDocument();

    if (!(first instanceof HTMLTextAreaElement)) throw new Error('not a textarea');
    first.setSelectionRange(17, 17);
    await user.click(screen.getByRole('button', { name: 'Split thought 1' }));
    // The new thought opens for editing; the one it came from is a row again.
    expect(screen.getByText('Rent is due soon.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Thought 2' })).toHaveValue('Sleep is bad.');
    expect(screen.getByRole('textbox', { name: 'Thought 2' })).toHaveFocus();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);

    // With the cursor at the end, Split falls back to the first sentence break.
    await user.click(screen.getByRole('button', { name: 'Done with thought 2' }));
    expect(screen.getByRole('button', { name: 'Edit thought 2' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Edit thought 1' }));
    await user.click(screen.getByRole('button', { name: 'Join with next: thought 1' }));
    const joined = screen.getByRole('textbox', { name: 'Thought 1' });
    if (!(joined instanceof HTMLTextAreaElement)) throw new Error('not a textarea');
    joined.setSelectionRange(joined.value.length, joined.value.length);
    await user.click(screen.getByRole('button', { name: 'Split thought 1' }));
    expect(screen.getByRole('textbox', { name: 'Thought 2' })).toHaveValue('Sleep is bad.');

    await user.click(screen.getByRole('button', { name: 'Remove thought 2' }));
    await user.click(screen.getByRole('button', { name: 'Edit thought 2' }));
    await user.click(screen.getByRole('button', { name: 'Remove thought 2' }));
    await user.click(screen.getByRole('button', { name: 'Edit thought 1' }));
    expect(screen.getByRole('button', { name: 'Remove thought 1' })).toBeDisabled();
    await user.clear(screen.getByRole('textbox', { name: 'Thought 1' }));
    expect(screen.getByRole('button', { name: 'Looks right' })).toBeDisabled();
  });

  it('keeps answers when going back, and resumes mid-sort after leaving', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.type(await screen.findByRole('textbox'), 'First worry here. Second worry here.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await user.click(await screen.findByRole('button', { name: 'Looks right' }));
    await screen.findByRole('heading', { name: 'Thought 1 of 2' });
    await user.click(screen.getByRole('radio', { name: 'A little' }));
    await user.click(screen.getByRole('radio', { name: 'Now' }));
    await user.click(screen.getByRole('button', { name: 'Act on it' }));
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await screen.findByRole('heading', { name: 'Thought 2 of 2' });
    await user.click(screen.getByRole('radio', { name: 'Yes' }));

    await user.click(screen.getByRole('button', { name: 'Back to the previous thought' }));
    expect(await screen.findByRole('heading', { name: 'Thought 1 of 2' })).toBeInTheDocument();
    expect(screen.getByText('A little · Now')).toBeInTheDocument();

    unmount();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Sort what you put down earlier' }));
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
  });

  it('clears the second answer when the first changes the question', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'A worry about the future.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await user.click(await screen.findByRole('button', { name: 'Looks right' }));
    await user.click(await screen.findByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    await user.click(screen.getByRole('button', { name: 'Change your answers' }));
    await user.click(screen.getByRole('radio', { name: 'No' }));
    expect(
      screen.getByRole('group', { name: 'How strong is the feeling right now?' }),
    ).toBeInTheDocument();
    expect(document.querySelector('.suggestion')).toBeNull();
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

describe('App: safety check (hazard H-10)', () => {
  async function unload(user: ReturnType<typeof userEvent.setup>, text: string) {
    render(<App />);
    await user.type(await screen.findByRole('textbox'), text);
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
  }

  it('asks directly before any sorting when the words are heavy', async () => {
    const user = userEvent.setup();
    await unload(user, 'Exams are close and sometimes I want to die.');
    await expectFocus(await screen.findByRole('heading', { name: 'Can I check something?' }));
    expect(
      screen.getByText('Are you thinking about suicide or hurting yourself right now?'),
    ).toBeInTheDocument();
    expect(await db.dumps.count()).toBe(1);
  });

  it.each(['Yes', 'I’m not sure'])(
    '"%s" opens Help now and does not return to sorting',
    async (answer) => {
      const user = userEvent.setup();
      await unload(user, 'I keep thinking about suicide.');
      await user.click(await screen.findByRole('button', { name: answer }));
      expect(screen.getByRole('link', { name: 'Call 14416' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
      // A plain, quiet close: no companion, no glow, no breezy words (UX-3, UX-11).
      expect(
        await screen.findByRole('heading', { name: 'Your words are saved.' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Look after yourself first.')).toBeInTheDocument();
      expect(screen.queryByText('You don’t need to hold this right now.')).toBeNull();
      expect(document.querySelector('.companion')).toBeNull();
      expect(document.querySelector('.glow-backdrop')).toBeNull();
      expect(screen.getByRole('button', { name: 'Help now' })).toBeInTheDocument();
    },
  );

  it('keeps the safety check plain: no glow and no update prompt (UX-11, QA-7)', async () => {
    const user = userEvent.setup();
    setUpdateReady(vi.fn());
    await unload(user, 'I keep thinking about suicide.');
    await screen.findByRole('heading', { name: 'Can I check something?' });
    expect(document.querySelector('.glow-backdrop')).toBeNull();
    expect(screen.queryByText('A new version of Mindspace is ready.')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    expect(screen.queryByText('A new version of Mindspace is ready.')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
    await user.click(await screen.findByRole('button', { name: 'Back to the start' }));
    expect(await screen.findByText('A new version of Mindspace is ready.')).toBeInTheDocument();
    expect(document.querySelector('.glow-backdrop')).not.toBeNull();
    act(() => {
      setUpdateReady(null);
    });
  });

  it('never animates the safety check or Help now (UX-7)', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const start = vi.fn((cb: () => void) => {
      cb();
    });
    Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true });
    try {
      await unload(user, 'I keep thinking about suicide.');
      await screen.findByRole('heading', { name: 'Can I check something?' });
      await user.click(screen.getByRole('button', { name: 'I’m not sure' }));
      await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
      await screen.findByRole('heading', { name: 'Your words are saved.' });
      expect(start).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Back to the start' }));
      expect(start).not.toHaveBeenCalled();
      // Ordinary screen changes still move.
      await user.click(await screen.findByRole('button', { name: 'History' }));
      expect(start).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(document, 'startViewTransition');
      vi.unstubAllGlobals();
    }
  });

  it('"No" continues to the thought cards', async () => {
    const user = userEvent.setup();
    await unload(user, 'I said I want to die of embarrassment, but I am fine.');
    await user.click(await screen.findByRole('button', { name: 'No, I’m safe right now' }));
    expect(
      await screen.findByRole('heading', { name: 'Here’s what you put down' }),
    ).toBeInTheDocument();
  });

  it('does not appear for everyday worries', async () => {
    const user = userEvent.setup();
    await unload(user, 'Rent is due on Friday.');
    expect(
      await screen.findByRole('heading', { name: 'Here’s what you put down' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Can I check something?' })).toBeNull();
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

  it('returns to the same thought after opening Help now mid-sort', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'One worry here. Another worry here.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await user.click(await screen.findByRole('button', { name: 'Looks right' }));
    await user.click(await screen.findByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Now' }));
    await user.click(screen.getByRole('button', { name: 'Act on it' }));
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await screen.findByRole('heading', { name: 'Thought 2 of 2' });
    await user.click(screen.getByRole('button', { name: 'Help now' }));
    await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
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
