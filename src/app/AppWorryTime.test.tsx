import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from '../data/appLock';
import { db } from '../data/db';
import { saveDump } from '../data/dumps';
import { saveResponse } from '../data/responses';
import { clearWorryTime, getWorryTime, setWorryTime } from '../data/settings';
import { chooseOutcome, getThoughts, saveThoughts } from '../data/thoughts';
import { App } from './App';

/** Worry time (PRD R26): set in Your data, offered in Plan, gone through on Unload. */
const at = (h: number, min = 0, day = 16) => new Date(2026, 11, day, h, min);
const SIX = 18 * 60;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(12));
  resetLockState('disabled');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.location.hash = '';
  document.documentElement.classList.remove('night');
});

/** A thought planned for a time on 16 December, saved at 8:00 that morning. */
async function planned(text: string, when: Date, forWorryTime = false): Promise<number> {
  const saved = at(8).getTime();
  const dumpId = await saveDump(text, 'typed', db, () => saved);
  await saveThoughts(dumpId, [text]);
  const [t] = await getThoughts(dumpId);
  if (t?.id === undefined) throw new Error('no thought');
  await chooseOutcome(t.id, 'plan', true);
  await saveResponse(
    t.id,
    { kind: 'plan', plannedFor: when.getTime(), forWorryTime },
    db,
    () => saved,
  );
  return t.id;
}

const CARD = { name: /^For your worry time:/ };
const USUAL_CARD = { name: /^You planned to come back to:/ };
const NOTHING = /^It’s your worry time, and nothing is waiting\./;
const NO_CLAIM = 'It’s your worry time. Anything new can go below.';
const USUAL_HINT = 'Put it all down. It doesn’t need to make sense.';

/** The app goes to the background and is opened again at another time. */
async function comeBackAt(when: Date) {
  const visibility = vi.spyOn(document, 'visibilityState', 'get');
  visibility.mockReturnValue('hidden');
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  vi.setSystemTime(when);
  visibility.mockReturnValue('visible');
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await act(() => new Promise((r) => setTimeout(r, 50)));
}
const press = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole('button', { name }));

describe('setting a worry time in Your data', () => {
  async function openRow() {
    const user = userEvent.setup();
    window.location.hash = '#data';
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^Worry time/ }));
    return user;
  }
  const row = () => screen.getByRole('button', { name: /^Worry time/ });

  it('is off until turned on, starts at 6 pm, and says so on its row', async () => {
    const user = await openRow();
    await waitFor(() => {
      expect(row()).toHaveTextContent('Off');
    });
    expect(await screen.findByLabelText('Time')).toHaveValue('18:00');
    await press(user, 'Turn on');
    expect(await screen.findByText(/^Worry time is on, every day at 6:00/)).toBeInTheDocument();
    expect(await getWorryTime()).toBe(SIX);
    await waitFor(() => {
      expect(row()).toHaveTextContent(/6:00/);
    });
  });

  it('refuses a time late at night, and says which ones work', async () => {
    const user = await openRow();
    const field = await screen.findByLabelText('Time');
    await user.clear(field);
    await user.type(field, '23:15');
    await press(user, 'Turn on');
    expect(await screen.findByText(/^Pick a time from 6:00.* to 9:00/)).toBeInTheDocument();
    expect(field).toHaveAccessibleDescription(/Pick a time from/);
    expect(await getWorryTime()).toBeNull();
  });

  it('turns off again, keeps focus, and reminds about the calendar', async () => {
    await setWorryTime(SIX);
    const user = await openRow();
    await screen.findByRole('button', { name: 'Turn off' });
    await press(user, 'Turn off');
    expect(await screen.findByText(/delete it in your calendar too/)).toBeInTheDocument();
    expect(await getWorryTime()).toBeNull();
    expect(screen.getByLabelText('Time')).toHaveFocus();
    expect(screen.queryByRole('button', { name: /daily reminder/ })).toBeNull();
  });

  it('takes along what was left for it, never a plan set for that hour, and says so', async () => {
    await setWorryTime(SIX);
    const left = await planned('What if I fail the exam', at(18), true);
    const own = await planned('Ring the doctor back at six', at(18));
    const user = await openRow();
    const field = await screen.findByLabelText('Time');
    await user.clear(field);
    await user.type(field, '16:30');
    // The reminder would still hold the old time.
    await user.click(screen.getByRole('button', { name: /daily reminder/ }));
    expect(await screen.findByText(/^Save the new time first/)).toBeInTheDocument();
    await press(user, 'Save');
    expect(
      await screen.findByText(/^Your worry time is now 4:30.*moved too\..*delete the old one/),
    ).toBeInTheDocument();
    expect((await db.thoughts.get(left))?.plannedFor).toBe(at(16, 30).getTime());
    expect((await db.thoughts.get(own))?.plannedFor).toBe(at(18).getTime());
  });

  it('takes it along after being switched off and on again, too', async () => {
    await setWorryTime(SIX);
    const left = await planned('What if I fail the exam', at(18), true);
    await clearWorryTime();
    expect(await setWorryTime(16 * 60 + 30)).toBe(true);
    expect((await db.thoughts.get(left))?.plannedFor).toBe(at(16, 30).getTime());
  });

  it('makes a daily reminder that says nothing about worry (H-13)', async () => {
    await setWorryTime(SIX);
    const files: Blob[] = [];
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: (b: Blob) => (files.push(b), 'blob:x'),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
    const user = await openRow();
    await user.click(await screen.findByRole('button', { name: /daily reminder/ }));
    expect(await screen.findByText(/Open it to add it to your calendar/)).toBeInTheDocument();
    const ics = (await files[0]?.text()) ?? '';
    expect(ics).toContain('DTSTART:20261216T180000');
    expect(ics).not.toMatch(/worry/i);
    vi.unstubAllGlobals();
  });
});

describe('leaving a thought for worry time', () => {
  async function toPlan() {
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'What if I fail the exam');
    await press(user, 'Put it down');
    await user.click(await screen.findByRole('button', { name: 'Looks right' }));
    await user.click(await screen.findByRole('radio', { name: 'Yes' }));
    await user.click(await screen.findByRole('radio', { name: 'Later' }));
    await user.click(await screen.findByRole('button', { name: 'Plan it' }));
    await screen.findByRole('heading', { name: 'Park it with a time' });
    return user;
  }

  it('is the first choice once one is set, for the next one', async () => {
    await setWorryTime(SIX);
    const user = await toPlan();
    const pick = await screen.findByRole('radio', { name: /^Worry time, today at 6:00/ });
    expect(screen.getAllByRole('radio')[0]).toBe(pick);
    await user.click(pick);
    await press(user, 'Save my plan');
    await screen.findByRole('heading', { name: 'Saved.' });
    expect((await db.thoughts.toArray())[0]?.plannedFor).toBe(at(18).getTime());
  });

  it('isn’t mentioned to anyone who hasn’t set one', async () => {
    await toPlan();
    await screen.findByRole('radio', { name: 'This evening' });
    expect(screen.queryByText(/worry time/i)).toBeNull();
  });
});

describe('going through what waits, in worry time', () => {
  it('goes one by one through everything due, and says when it can end', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    const exam = await planned('What if I fail the exam', at(18));
    const boiler = await planned('Call the landlord', at(17));
    const tomorrow = await planned('Not due yet', at(9, 0, 17));
    vi.setSystemTime(at(18, 20)); // Late is fine.
    render(<App />);

    const first = await screen.findByRole('region', CARD);
    expect(screen.getByText(/^It’s your worry time\./)).toBeInTheDocument();
    expect(within(first).getByText('What if I fail the exam')).toBeInTheDocument();
    expect(within(first).getByText(/let it rest\.$/)).toBeInTheDocument();
    // One at a time, and nothing says how many are left.
    expect(screen.queryByText('Call the landlord')).toBeNull();
    expect(screen.getByRole('heading', { name: 'What’s on your mind?' })).toHaveFocus();

    await press(user, 'Let it rest');
    expect(await screen.findByText('Letting it rest.')).toBeInTheDocument();
    await press(user, 'Next one');
    const second = await screen.findByRole('region', CARD);
    await waitFor(() => {
      expect(second).toHaveFocus();
    });
    expect(within(second).getByText('Call the landlord')).toBeInTheDocument();
    await press(user, 'It’s done');
    expect(
      await screen.findByText(/^Marked as done\..* your worry time can end here\.$/),
    ).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Next one' })).toBeNull();
    expect(screen.queryByText(/\b\d+ (left|more|of)\b/)).toBeNull();

    expect(await db.thoughts.get(exam)).toMatchObject({ checkIn: 'rested' });
    expect(await db.thoughts.get(boiler)).toMatchObject({ checkIn: 'done' });
    expect((await db.thoughts.get(tomorrow))?.checkIn ?? null).toBeNull();
  });

  it('"Not yet" can leave it for the next worry time', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    const id = await planned('What if I fail the exam', at(18));
    vi.setSystemTime(at(18, 5));
    render(<App />);
    await screen.findByRole('region', CARD);
    await press(user, 'Not yet');
    await user.click(await screen.findByRole('radio', { name: /^Worry time, tomorrow at 6:00/ }));
    await press(user, 'Save new time');
    expect(
      await screen.findByText(/^New time: Tomorrow at 6:00.* can end here\.$/),
    ).toBeInTheDocument();
    expect((await db.thoughts.get(id))?.plannedFor).toBe(at(18, 0, 17).getTime());
  });

  it('Undo brings the answered one back', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    const id = await planned('What if I fail the exam', at(18));
    vi.setSystemTime(at(18, 5));
    render(<App />);
    await screen.findByRole('region', CARD);
    await press(user, 'It’s done');
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('region', CARD)).toBeInTheDocument();
    expect((await db.thoughts.get(id))?.checkIn).toBeNull();
  });

  it('says so when nothing is waiting, and only then', async () => {
    await setWorryTime(SIX);
    vi.setSystemTime(at(18, 5));
    const { unmount } = render(<App />);
    expect(await screen.findByText(NOTHING)).toBeInTheDocument();
    expect(screen.queryByText(/waiting below/)).toBeNull();
    unmount();
    vi.setSystemTime(at(19, 30));
    render(<App />);
    await screen.findByRole('heading', { name: 'What’s on your mind?' });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByText(/worry time/)).toBeNull();
  });

  it('is the ordinary single card at any other time', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    await planned('First', at(9));
    await planned('Second', at(10));
    vi.setSystemTime(at(12));
    render(<App />);
    await screen.findByRole('region', USUAL_CARD);
    await press(user, 'It’s done');
    expect(await screen.findByText('Marked as done. That one can close.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next one' })).toBeNull();
  });

  it('never brings up words about suicide or self-harm (H-23)', async () => {
    await setWorryTime(SIX);
    await planned('I want to die', at(18));
    vi.setSystemTime(at(18, 5));
    render(<App />);
    // And doesn't say that nothing is waiting, which wouldn't be true.
    expect(await screen.findByText(NO_CLAIM)).toBeInTheDocument();
    expect(screen.queryByText('I want to die')).toBeNull();
  });

  it('doesn’t say that nothing is waiting when a plan was shown often enough already', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    const id = await planned('What if I fail the exam', at(18));
    const { unmount } = render(<App />);
    await db.thoughts.update(id, { offeredDays: 3, offeredAt: at(18).getTime() });
    unmount();
    await planned('Call the landlord', at(18, 0, 19));
    vi.setSystemTime(at(18, 5, 19));
    render(<App />);
    expect(await screen.findByRole('region', CARD)).toHaveTextContent('Call the landlord');
    await press(user, 'It’s done');
    expect(
      await screen.findByText('Marked as done. That one can close. Your worry time can end here.'),
    ).toBeInTheDocument();
    expect(screen.getByText(NO_CLAIM)).toBeInTheDocument();
  });

  it('looks again at “Next one”: what went in another tab is never shown', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    const other = await planned('Call the landlord', at(17));
    await planned('What if I fail the exam', at(18));
    vi.setSystemTime(at(18, 5));
    render(<App />);
    await screen.findByRole('region', CARD);
    await press(user, 'It’s done');
    const next = await screen.findByRole('button', { name: 'Next one' });
    await db.thoughts.delete(other);
    await user.click(next);
    const end = await screen.findByText('That’s everything, so your worry time can end here.');
    expect(end).toHaveFocus();
    expect(screen.queryByText('Call the landlord')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next one' })).toBeNull();
  });

  it('doesn’t change the line above the box while someone is writing', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    vi.setSystemTime(at(17, 30));
    render(<App />);
    const box = await screen.findByRole('textbox');
    await user.type(box, 'Half a sent');
    await comeBackAt(at(18, 1));
    expect(screen.getByText(USUAL_HINT)).toBeInTheDocument();
    await user.clear(box);
    expect(await screen.findByText(NOTHING)).toBeInTheDocument();
  });

  it('has begun when the app is opened again, however long the phone slept', async () => {
    await setWorryTime(SIX);
    await planned('What if I fail the exam', at(18));
    vi.setSystemTime(at(17, 30));
    render(<App />);
    expect(await screen.findByText(USUAL_HINT)).toBeInTheDocument();
    await comeBackAt(at(18, 20));
    expect(await screen.findByRole('region', CARD)).toBeInTheDocument();
    expect(
      screen.getByText(/^It’s your worry time\. See what’s waiting below/),
    ).toBeInTheDocument();
  });

  it('takes the card that was already open as its first', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    await planned('Call the landlord', at(17));
    await planned('What if I fail the exam', at(18));
    vi.setSystemTime(at(17, 55));
    render(<App />);
    expect(await screen.findByRole('region', USUAL_CARD)).toHaveTextContent('Call the landlord');
    await comeBackAt(at(18, 1));
    const card = await screen.findByRole('region', CARD);
    expect(card).toHaveTextContent('Call the landlord');
    await press(user, 'It’s done');
    await user.click(await screen.findByRole('button', { name: 'Next one' }));
    expect(await screen.findByText('What if I fail the exam')).toBeInTheDocument();
  });

  it('can be finished after the hour is over', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    await planned('Call the landlord', at(17));
    await planned('What if I fail the exam', at(18));
    vi.setSystemTime(at(18, 59));
    render(<App />);
    await screen.findByRole('region', CARD);
    await press(user, 'It’s done');
    await screen.findByRole('button', { name: 'Next one' });
    // Its hour ends while the answer is on screen: what was offered stays.
    await comeBackAt(at(19, 2));
    expect(screen.getByText(USUAL_HINT)).toBeInTheDocument();
    await press(user, 'Next one');
    expect(await screen.findByRole('region', CARD)).toHaveTextContent('Call the landlord');
    await press(user, 'Let it rest');
    expect(await screen.findByText(/^Letting it rest\..* can end here\.$/)).toBeInTheDocument();
  });

  it('brings a new card in place of an answer from hours ago', async () => {
    const user = userEvent.setup();
    await setWorryTime(SIX);
    await planned('Call the landlord', at(9));
    await planned('What if I fail the exam', at(18));
    vi.setSystemTime(at(12));
    render(<App />);
    await screen.findByRole('region', USUAL_CARD);
    await press(user, 'It’s done');
    await screen.findByText('Marked as done. That one can close.');
    await comeBackAt(at(18, 5));
    expect(await screen.findByRole('region', CARD)).toHaveTextContent('What if I fail the exam');
    expect(screen.queryByText(/^Marked as done/)).toBeNull();
  });
});
