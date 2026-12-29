import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { App } from './App';

// Midday, so night mode never interferes.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

type User = ReturnType<typeof userEvent.setup>;

async function putDown(user: User, text: string) {
  await user.type(await screen.findByRole('textbox', { name: /what’s on your mind/i }), text);
  await user.click(screen.getByRole('button', { name: 'Put it down' }));
}

async function toSort(user: User, text: string) {
  await putDown(user, text);
  await user.click(await screen.findByRole('button', { name: 'Looks right' }));
  await screen.findByRole('heading', { name: /^Thought 1 of/ });
}

async function helpAndBack(user: User) {
  await user.click(screen.getByRole('button', { name: 'Help now' }));
  await user.click(screen.getByRole('button', { name: 'Back to Mindspace' }));
}

describe('leaving a step and coming back (QA-1, QA-12)', () => {
  it('Help now mid-step returns to the same step, and its plan can still be saved', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toSort(user, 'Slides for Monday. Rent is due.');
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    await user.click(screen.getByRole('button', { name: 'Plan it' }));
    await screen.findByRole('heading', { name: 'Park it with a time' });

    await helpAndBack(user);
    expect(await screen.findByRole('heading', { name: 'Park it with a time' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Tomorrow morning' }));
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    const [first] = await db.thoughts.toArray();
    expect(first?.plannedFor).not.toBeNull();
  });

  it('Help now returns to the card you were on, even after going back', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toSort(user, 'First worry here. Second worry here.');
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Now' }));
    await user.click(screen.getByRole('button', { name: 'Act on it' }));
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await screen.findByRole('heading', { name: 'Thought 2 of 2' });
    await user.click(screen.getByRole('button', { name: 'Back to the previous thought' }));
    await screen.findByRole('heading', { name: 'Thought 1 of 2' });

    await helpAndBack(user);
    expect(await screen.findByRole('heading', { name: 'Thought 1 of 2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'You chose: Act' })).toBeInTheDocument();
  });

  it('closing the app during the last step resumes there, and still asks "Lighter?"', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await toSort(user, 'Only worry.');
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Manageable' }));
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await screen.findByRole('heading', { name: 'Let it drift away' });

    unmount();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Sort what you put down earlier' }));
    expect(await screen.findByRole('heading', { name: 'Let it drift away' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Lighter than before?')).toBeInTheDocument();
  });
});

describe('"Lighter than before?" is asked exactly once (QA-2, UX-4)', () => {
  it('a double tap on the last step still asks it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toSort(user, 'Only worry.');
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Strong' }));
    await user.click(screen.getByRole('button', { name: 'Soothe first' }));
    await user.click(await screen.findByRole('button', { name: 'Anxious' }));
    await user.click(await screen.findByRole('button', { name: 'Breathe for a minute' }));
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    await user.dblClick(await screen.findByRole('button', { name: 'Finish here' }));
    expect(await screen.findByText('Lighter than before?')).toBeInTheDocument();
  });

  it('is not asked again after History and back', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toSort(user, 'Only worry.');
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Manageable' }));
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await user.click(await screen.findByRole('button', { name: 'Not really' }));
    await screen.findByText('Thanks. That stays on this device.');

    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(screen.getByRole('button', { name: 'Mindspace' }));
    expect(await screen.findByRole('heading', { name: 'Saved.' })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.querySelector('.lighter-slot')).toBeNull();
    });
    expect(screen.queryByText('Lighter than before?')).toBeNull();
    expect((await db.dumps.toArray())[0]?.lighter).toBe(false);
  });
});

describe('saved words stay saved (UX-1)', () => {
  it('"Save without sorting", then "Put something else down", starts with an empty box', async () => {
    const user = userEvent.setup();
    render(<App />);
    // Two sessions in a row, as in the review.
    await putDown(user, 'First entry.');
    await user.click(await screen.findByRole('button', { name: 'Save without sorting' }));
    await user.click(await screen.findByRole('button', { name: 'Put something else down' }));
    await putDown(user, 'Words I already saved.');
    await user.click(await screen.findByRole('button', { name: 'Save without sorting' }));
    await user.click(await screen.findByRole('button', { name: 'Put something else down' }));

    const box = await screen.findByRole('textbox', { name: /what’s on your mind/i });
    // Give any late draft write time to land.
    await new Promise((r) => setTimeout(r, 600));
    expect(box).toHaveValue('');
    expect(await db.drafts.get('current')).toBeUndefined();
    expect(await db.dumps.count()).toBe(2);
  });
});

describe('Separate keeps its edits (QA-4)', () => {
  it('after Help now and after closing the app', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await putDown(user, 'Rent is due soon. Sleep is bad.');
    await user.click(await screen.findByRole('button', { name: 'Edit thought 1' }));
    const first = screen.getByRole('textbox', { name: 'Thought 1' });
    await user.clear(first);
    await user.type(first, 'Rent is due on Friday.');
    await user.click(screen.getByRole('button', { name: 'Join with next: thought 1' }));
    await waitFor(async () => {
      expect(await db.drafts.get('separate')).toBeDefined();
    });

    await helpAndBack(user);
    expect(await screen.findByText('Rent is due on Friday. Sleep is bad.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit thought 2' })).toBeNull();

    unmount();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Sort what you put down earlier' }));
    expect(await screen.findByText('Rent is due on Friday. Sleep is bad.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    await screen.findByRole('heading', { name: 'Thought 1 of 1' });
    expect(await db.drafts.get('separate')).toBeUndefined();
  });

  it('moves focus to a neighbouring card after Remove (A11Y-2)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await putDown(user, 'One thing here. Two things here. Three things here.');
    await user.click(await screen.findByRole('button', { name: 'Edit thought 2' }));
    await user.click(screen.getByRole('button', { name: 'Remove thought 2' }));
    expect(screen.getByRole('button', { name: 'Edit thought 1' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Edit thought 1' }));
    await user.click(screen.getByRole('button', { name: 'Remove thought 1' }));
    expect(screen.getByText('Three things here.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit thought 1' })).toHaveFocus();
  });
});

describe('the browser’s Back stays inside a session (UX-2)', () => {
  async function back() {
    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 50));
    });
  }

  it('steps back: step → card → previous card → Separate → Unload with the entry kept', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toSort(user, 'First worry here. Second worry here.');
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Now' }));
    await user.click(screen.getByRole('button', { name: 'Act on it' }));
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await user.click(await screen.findByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    await user.click(screen.getByRole('button', { name: 'Plan it' }));
    await screen.findByRole('heading', { name: 'Park it with a time' });

    await back();
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'You chose: Plan' })).toBeInTheDocument();
    await back();
    expect(await screen.findByRole('heading', { name: 'Thought 1 of 2' })).toBeInTheDocument();
    await back();
    expect(await screen.findByRole('button', { name: 'Edit thought 2' })).toBeInTheDocument();
    expect(screen.getByText('Second worry here.')).toBeInTheDocument();
    await back();
    expect(await screen.findByRole('textbox', { name: /what’s on your mind/i })).toHaveValue('');
    expect(
      await screen.findByRole('button', { name: 'Sort what you put down earlier' }),
    ).toBeInTheDocument();
    expect(await db.dumps.count()).toBe(1);
  });

  it('keeps the safety check on screen', async () => {
    const user = userEvent.setup();
    render(<App />);
    await putDown(user, 'I keep thinking about suicide.');
    await screen.findByRole('heading', { name: 'Can I check something?' });
    await back();
    expect(screen.getByRole('heading', { name: 'Can I check something?' })).toBeInTheDocument();
  });
});
