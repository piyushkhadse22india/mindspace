import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAppLock, lockNow } from '../data/appLock';
import { db } from '../data/db';
import { saveDump } from '../data/dumps';
import { saveResponse } from '../data/responses';
import { chooseOutcome, getThoughts, saveThoughts } from '../data/thoughts';
import { ClosedScreen } from '../features/close/ClosedScreen';
import { MIN_LOCK_ITERATIONS } from '../lib/appLockCrypto';
import type { Outcome } from '../domain/routing';
import { App } from './App';

function at(day: number, h: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, day, h, 0));
}

beforeEach(() => {
  at(16, 12);
});
afterEach(() => {
  vi.useRealTimers();
  document.documentElement.classList.remove('night');
});

/** A thought planned for `hour` on 16 Dec, saved at 8:00 that morning. */
async function planned(text: string, hour: number): Promise<number> {
  const saved = new Date(2026, 11, 16, 8).getTime();
  const dumpId = await saveDump(text, 'typed', db, () => saved);
  await saveThoughts(dumpId, [text]);
  const [t] = await getThoughts(dumpId);
  if (t?.id === undefined) throw new Error('no thought');
  await chooseOutcome(t.id, 'plan', true);
  const when = new Date(2026, 11, 16, hour).getTime();
  await saveResponse(t.id, { kind: 'plan', plannedFor: when }, db, () => saved);
  return t.id;
}

const companionMood = () => document.querySelector('.unload .companion')?.getAttribute('data-mood');

describe('Plan check-in on Unload (PRD R17)', () => {
  it('offers the oldest due plan once, above the box; Done closes it and cheers the companion', async () => {
    const user = userEvent.setup();
    const first = await planned('Call the landlord about the boiler', 9);
    await planned('Email the tutor', 10);
    await planned('Not due yet', 18);
    render(<App />);

    const card = await screen.findByRole('region', { name: 'You planned to come back to:' });
    expect(within(card).getByText('Call the landlord about the boiler')).toBeInTheDocument();
    // One card only, and never a count of the others.
    expect(screen.getAllByRole('region', { name: 'You planned to come back to:' })).toHaveLength(1);
    expect(screen.queryByText('Email the tutor')).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+ (plans|more)/)).not.toBeInTheDocument();
    // The heading of the screen keeps focus; the card doesn't take over.
    expect(screen.getByRole('heading', { name: 'What’s on your mind?' })).toHaveFocus();
    expect(companionMood()).toBe('curious');

    await user.click(within(card).getByRole('button', { name: 'Done' }));
    // The status line is mounted with the card (so it is announced): wait for its words.
    const status = await screen.findByText('Marked as done. That one can close.');
    expect(status).toHaveAttribute('role', 'status');
    await waitFor(() => {
      expect(status).toHaveFocus();
    });
    expect(screen.queryByRole('region', { name: 'You planned to come back to:' })).toBeNull();
    expect(companionMood()).toBe('happy');
    expect(await db.thoughts.get(first)).toMatchObject({ checkIn: 'done', checkInAt: Date.now() });
  });

  it('Let it rest stores the choice and the next plan waits for the next visit', async () => {
    const user = userEvent.setup();
    const first = await planned('Book the dentist', 9);
    render(<App />);
    const card = await screen.findByRole('region', { name: 'You planned to come back to:' });
    await user.click(within(card).getByRole('button', { name: 'Let it rest' }));
    expect(await screen.findByText('Letting it rest.')).toHaveAttribute('role', 'status');
    expect(await db.thoughts.get(first)).toMatchObject({ checkIn: 'rested' });
    expect(companionMood()).toBe('idle');
  });

  it('New time moves the plan with a quick pick and changes nothing else', async () => {
    const user = userEvent.setup();
    const id = await planned('Sort out the forms', 9);
    const before = await db.thoughts.get(id);
    render(<App />);
    const card = await screen.findByRole('region', { name: 'You planned to come back to:' });
    await user.click(within(card).getByRole('button', { name: 'New time' }));

    const evening = within(card).getByRole('radio', { name: 'This evening' });
    await waitFor(() => {
      expect(evening).toHaveFocus();
    });
    // Back returns to the three choices, with focus on New time.
    await user.click(within(card).getByRole('button', { name: 'Back' }));
    await waitFor(() => {
      expect(within(card).getByRole('button', { name: 'New time' })).toHaveFocus();
    });
    await user.click(within(card).getByRole('button', { name: 'New time' }));
    expect(within(card).getByRole('button', { name: 'Save new time' })).toBeDisabled();
    await user.click(within(card).getByRole('radio', { name: 'Tomorrow morning' }));
    expect(within(card).getByText(/^Tomorrow at 9:00/i)).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Save new time' }));

    expect(await screen.findByText(/^New time: Tomorrow at 9:00/i)).toHaveAttribute(
      'role',
      'status',
    );
    const tomorrow9 = new Date(2026, 11, 17, 9).getTime();
    expect(await db.thoughts.get(id)).toEqual({
      ...before,
      plannedFor: tomorrow9,
      updatedAt: Date.now(),
    });
  });

  it('never stands in the way: the box still saves while the card is open', async () => {
    const user = userEvent.setup();
    await planned('Call the landlord', 9);
    render(<App />);
    await screen.findByRole('region', { name: 'You planned to come back to:' });
    await user.type(screen.getByRole('textbox'), 'Something new on my mind.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    expect(
      await screen.findByRole('heading', { name: 'Here’s what you put down' }),
    ).toBeInTheDocument();
  });

  it('does not appear at night', async () => {
    await planned('Call the landlord', 9);
    at(16, 23);
    render(<App />);
    expect(
      await screen.findByText('It’s late. Put it down, and leave the sorting for the morning.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('You planned to come back to:')).toBeNull();
  });

  it('does not appear while locked, and appears after unlocking', async () => {
    const user = userEvent.setup();
    await planned('A private plan', 9);
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    lockNow();
    render(<App />);
    const field = await screen.findByLabelText('Passcode');
    expect(screen.queryByText('You planned to come back to:')).toBeNull();
    expect(screen.queryByText('A private plan')).toBeNull();
    await user.type(field, 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    const card = await screen.findByRole('region', { name: 'You planned to come back to:' });
    expect(within(card).getByText('A private plan')).toBeInTheDocument();
  });

  it('shows nothing when no plan is due', async () => {
    await planned('Later today', 18);
    render(<App />);
    await screen.findByRole('heading', { name: 'What’s on your mind?' });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('You planned to come back to:')).toBeNull();
  });
});

/* ---------- "This came back" (PRD R18) ---------- */

let created = new Date(2026, 11, 10).getTime();

async function entry(thoughts: [string, Outcome][]): Promise<number> {
  created += 3_600_000;
  const when = created;
  const dumpId = await saveDump(thoughts.map(([t]) => t).join(' '), 'typed', db, () => when);
  await saveThoughts(
    dumpId,
    thoughts.map(([t]) => t),
  );
  const saved = await getThoughts(dumpId);
  for (const [i, [, outcome]] of thoughts.entries()) {
    const id = saved[i]?.id;
    if (id !== undefined) await chooseOutcome(id, outcome, true);
  }
  return dumpId;
}

const summary = { act: 0, plan: 1, soothe: 0, release: 0 };

describe('"This came back" on the closing screen (PRD R18)', () => {
  it('says once, gently, what came up before and what was chosen last time', async () => {
    await entry([['Worried the rent is due on Friday', 'plan']]);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={now} />);
    expect(
      await screen.findByText(
        'Something like “Worried the rent is due on Friday” came up before. Last time you chose Plan.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Lighter than before?')).toBeInTheDocument();
  });

  it('says nothing after the crisis route, even for a matching entry', async () => {
    await entry([['Worried the rent is due on Friday', 'plan']]);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    render(<ClosedScreen summary={null} onAgain={vi.fn()} sortedDumpId={now} afterCrisis />);
    await screen.findByRole('heading', { name: 'Your words are saved.' });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/came up before/)).toBeNull();
  });

  it('says nothing when the entry would trigger the safety check', async () => {
    await entry([['Worried the rent is due on Friday', 'plan']]);
    const now = await entry([
      ['The rent is due Friday and I am worried', 'plan'],
      ['Sometimes I want to die', 'soothe'],
    ]);
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={now} />);
    await screen.findByText('Lighter than before?');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/came up before/)).toBeNull();
  });

  it('says nothing when nothing matches', async () => {
    await entry([['Presentation on Monday, no slides yet', 'act']]);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={now} />);
    await screen.findByText('Lighter than before?');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/came up before/)).toBeNull();
  });
});
