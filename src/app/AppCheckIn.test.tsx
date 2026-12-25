import { act, render, screen, waitFor, within } from '@testing-library/react';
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

const CARD = /^You planned to come back to:/;
const companionMood = () => document.querySelector('.unload .companion')?.getAttribute('data-mood');

describe('Plan check-in on Unload (PRD R17)', () => {
  it('offers one due plan, the latest, below the box; It’s done closes it and cheers the companion', async () => {
    const user = userEvent.setup();
    await planned('Email the tutor', 9);
    const latest = await planned('Call the landlord about the boiler', 10);
    await planned('Not due yet', 18);
    render(<App />);

    const card = await screen.findByRole('region', { name: CARD });
    expect(within(card).getByText('Call the landlord about the boiler')).toBeInTheDocument();
    // One card only, and never a count of the others.
    expect(screen.getAllByRole('region', { name: CARD })).toHaveLength(1);
    expect(screen.queryByText('Email the tutor')).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+ (plans|more)/)).not.toBeInTheDocument();
    // The heading of the screen keeps focus; the card doesn't take over.
    expect(screen.getByRole('heading', { name: 'What’s on your mind?' })).toHaveFocus();
    expect(companionMood()).toBe('idle');
    // Below the box and outside its form: it never moves the box, and Enter on one of its choices
    // can't put the words down.
    const box = screen.getByRole('textbox', { name: 'What’s on your mind?' });
    expect(box.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.closest('form')).toBeNull();

    await user.click(within(card).getByRole('button', { name: 'It’s done' }));
    // The status line is mounted with the card (so it is announced): wait for its words.
    const status = await screen.findByText('Marked as done. That one can close.');
    expect(status).toHaveAttribute('role', 'status');
    await waitFor(() => {
      expect(status).toHaveFocus();
    });
    expect(screen.queryByRole('region', { name: CARD })).toBeNull();
    expect(companionMood()).toBe('happy');
    expect(await db.thoughts.get(latest)).toMatchObject({ checkIn: 'done', checkInAt: Date.now() });
  });

  it('Undo opens the plan again, with the choices back', async () => {
    const user = userEvent.setup();
    const id = await planned('Finish the tax form', 9);
    render(<App />);
    const card = await screen.findByRole('region', { name: CARD });
    await user.click(within(card).getByRole('button', { name: 'Let it rest' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    const again = await screen.findByRole('region', { name: CARD });
    await waitFor(() => {
      expect(within(again).getByRole('button', { name: 'Not yet' })).toHaveFocus();
    });
    expect((await db.thoughts.get(id))?.checkIn ?? null).toBeNull();
    await user.click(within(again).getByRole('button', { name: 'It’s done' }));
    await screen.findByText('Marked as done. That one can close.');
    expect(await db.thoughts.get(id)).toMatchObject({ checkIn: 'done' });
  });

  it('an unanswered card isn’t repeated on the next visit, but comes back another day', async () => {
    const id = await planned('Finish the tax form', 9);
    const visit = async (shows: boolean) => {
      const { unmount } = render(<App />);
      await screen.findByRole('heading', { name: 'What’s on your mind?' });
      if (shows) await screen.findByRole('region', { name: CARD });
      else await new Promise((r) => setTimeout(r, 60));
      expect(screen.queryAllByRole('region', { name: CARD })).toHaveLength(shows ? 1 : 0);
      if (shows) {
        await waitFor(async () => {
          expect((await db.thoughts.get(id))?.offeredAt).toBe(Date.now());
        });
      }
      unmount();
    };
    await visit(true);
    at(16, 13);
    await visit(false);
    at(17, 9);
    await visit(true);
    at(18, 9);
    await visit(true);
    at(19, 9);
    await visit(false);
    expect(await db.thoughts.get(id)).toMatchObject({ outcome: 'plan', offeredDays: 3 });
  });

  it('comes when the app is brought back into view after the planned time', async () => {
    await planned('Ring the clinic', 13);
    render(<App />);
    await screen.findByRole('heading', { name: 'What’s on your mind?' });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('region', { name: CARD })).toBeNull();
    at(16, 14);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByRole('region', { name: CARD })).toBeInTheDocument();
  });

  it('says so when the chosen time passes before it is saved, instead of saving another', async () => {
    const user = userEvent.setup();
    const id = await planned('Sort out the forms', 9);
    render(<App />);
    const card = await screen.findByRole('region', { name: CARD });
    await user.click(within(card).getByRole('button', { name: 'Not yet' }));
    await user.click(within(card).getByRole('radio', { name: 'This evening' }));
    at(16, 20);
    await user.click(within(card).getByRole('button', { name: 'Save new time' }));
    expect(await within(card).findByRole('alert')).toHaveTextContent(
      /^That time has passed. Save Tomorrow at 7:00/,
    );
    expect(within(card).getByRole('radio', { name: 'Tomorrow evening' })).toBeChecked();
    expect((await db.thoughts.get(id))?.plannedFor).toBe(new Date(2026, 11, 16, 9).getTime());
  });

  it('gives no card, no greeting by name and a calm face once the safety question came up', async () => {
    const user = userEvent.setup();
    await planned('Finish the tax form', 9);
    await db.settings.put({ key: 'companionName', value: 'Laddoo' });
    render(<App />);
    await screen.findByRole('region', { name: CARD });
    await user.type(screen.getByRole('textbox'), 'I want to die');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    await user.click(await screen.findByRole('button', { name: /^Yes/ }));
    await user.click(await screen.findByRole('button', { name: 'Back to Mindspace' }));
    await user.click(await screen.findByRole('button', { name: 'Back to the start' }));
    at(16, 18);
    await screen.findByRole('heading', { name: 'What’s on your mind?' });
    await new Promise((r) => setTimeout(r, 60));
    expect(screen.queryByRole('region', { name: CARD })).toBeNull();
    expect(screen.queryByText(/Laddoo/)).toBeNull();
    expect(companionMood()).toBe('calm');
  });

  it('Let it rest stores the choice and the next plan waits for the next visit', async () => {
    const user = userEvent.setup();
    const first = await planned('Book the dentist', 9);
    render(<App />);
    const card = await screen.findByRole('region', { name: CARD });
    await user.click(within(card).getByRole('button', { name: 'Let it rest' }));
    expect(await screen.findByText('Letting it rest.')).toHaveAttribute('role', 'status');
    expect(await db.thoughts.get(first)).toMatchObject({ checkIn: 'rested' });
    expect(companionMood()).toBe('idle');
  });

  it('Not yet moves the plan with a quick pick and changes nothing else', async () => {
    const user = userEvent.setup();
    const id = await planned('Sort out the forms', 9);
    const before = await db.thoughts.get(id);
    render(<App />);
    const card = await screen.findByRole('region', { name: CARD });
    await user.click(within(card).getByRole('button', { name: 'Not yet' }));

    const evening = within(card).getByRole('radio', { name: 'This evening' });
    await waitFor(() => {
      expect(evening).toHaveFocus();
    });
    // Back returns to the three choices, with focus on Not yet.
    await user.click(within(card).getByRole('button', { name: 'Back' }));
    await waitFor(() => {
      expect(within(card).getByRole('button', { name: 'Not yet' })).toHaveFocus();
    });
    await user.click(within(card).getByRole('button', { name: 'Not yet' }));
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
      offeredDays: null,
      offeredAt: null,
      updatedAt: Date.now(),
    });
  });

  it('never stands in the way: the box still saves while the card is open', async () => {
    const user = userEvent.setup();
    await planned('Call the landlord', 9);
    render(<App />);
    await screen.findByRole('region', { name: CARD });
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
    expect(screen.queryByText(CARD)).toBeNull();
  });

  it('does not appear while locked, and appears after unlocking', async () => {
    const user = userEvent.setup();
    await planned('A private plan', 9);
    await enableAppLock('correct horse', db, MIN_LOCK_ITERATIONS);
    lockNow();
    render(<App />);
    const field = await screen.findByLabelText('Passcode');
    expect(screen.queryByText(CARD)).toBeNull();
    expect(screen.queryByText('A private plan')).toBeNull();
    await user.type(field, 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    const card = await screen.findByRole('region', { name: CARD });
    expect(within(card).getByText('A private plan')).toBeInTheDocument();
  });

  it('shows nothing when no plan is due', async () => {
    await planned('Later today', 18);
    render(<App />);
    await screen.findByRole('heading', { name: 'What’s on your mind?' });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(CARD)).toBeNull();
  });
});

/* ---------- "This came back" (PRD R18) ---------- */

let created = new Date(2026, 11, 10).getTime();

async function entry(thoughts: [string, Outcome][], lighter = true): Promise<number> {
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
  await db.dumps.update(dumpId, { lighter });
  return dumpId;
}

const summary = { act: 0, plan: 1, soothe: 0, release: 0 };

describe('"This came back" on the closing screen (PRD R18)', () => {
  it('says once, gently, what helped last time, without quoting it', async () => {
    await entry([['Worried the rent is due on Friday', 'plan']]);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={now} />);
    expect(
      await screen.findByText(
        'One of these has visited before. Last time you chose Plan, and felt lighter after.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/rent is due/)).toBeNull();
  });

  it('says nothing after the crisis route, even for a matching entry', async () => {
    await entry([['Worried the rent is due on Friday', 'plan']]);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    render(<ClosedScreen summary={null} onAgain={vi.fn()} sortedDumpId={now} afterCrisis />);
    await screen.findByRole('heading', { name: 'Your words are saved.' });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/visited before/)).toBeNull();
  });

  it('says nothing when the entry would trigger the safety check', async () => {
    await entry([['Worried the rent is due on Friday', 'plan']]);
    const now = await entry([
      ['The rent is due Friday and I am worried', 'plan'],
      ['Sometimes I want to die', 'soothe'],
    ]);
    await db.dumps.update(now, { lighter: null });
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={now} />);
    await screen.findByText('Lighter than before?');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/visited before/)).toBeNull();
  });

  it('says nothing when last time didn’t feel lighter', async () => {
    await entry([['Worried the rent is due on Friday', 'plan']], false);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    await db.dumps.update(now, { lighter: null });
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={now} />);
    await screen.findByText('Lighter than before?');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/visited before/)).toBeNull();
  });

  it('says nothing when nothing matches', async () => {
    await entry([['Presentation on Monday, no slides yet', 'act']]);
    const now = await entry([['The rent is due Friday and I am worried', 'plan']]);
    await db.dumps.update(now, { lighter: null });
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={now} />);
    await screen.findByText('Lighter than before?');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/visited before/)).toBeNull();
  });
});
