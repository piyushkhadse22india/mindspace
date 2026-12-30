import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from '../data/appLock';
import { db } from '../data/db';
import { saveDump } from '../data/dumps';
import { getOpenSteps } from '../data/openSteps';
import { changeOutcome } from '../data/history';
import { keepStepWords, saveKindWords, saveResponse } from '../data/responses';
import { chooseOutcome, getThoughts, saveThoughts } from '../data/thoughts';
import { DOUBLE_TAP_MS, SAFETY_WAIT_MS } from '../lib/useScreenStart';
import { App } from './App';

/** Steps that follow through, and "Pretend it's mine" (PRD R30, R31, H-30), in the whole app. */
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

type User = ReturnType<typeof userEvent.setup>;
const pause = () => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 20));

async function toStep(user: User, text: string, first: string, second: string, action: string) {
  await user.type(await screen.findByRole('textbox', { name: BOX }), text);
  await user.click(screen.getByRole('button', { name: 'Put it down' }));
  await user.click(await screen.findByRole('button', { name: 'Looks right' }));
  await user.click(await screen.findByRole('radio', { name: first }));
  await user.click(screen.getByRole('radio', { name: second }));
  await pause();
  await user.click(screen.getByRole('button', { name: action }));
}

describe('words written in a step', () => {
  it('bring the safety question at once; once safe, sorting goes on and nothing pretends', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toStep(user, 'Bad day at work. Rent is due soon.', 'Yes', 'Now', 'Act on it');
    await user.type(await screen.findByRole('textbox', { name: /one small step/ }), 'end my life');
    await user.click(screen.getByRole('button', { name: 'Save my step' }));
    await screen.findByRole('heading', { name: 'Can I check something?' });
    await pause();
    await user.click(screen.getByRole('button', { name: /^No/ }));
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Manageable' }));
    await pause();
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await screen.findByRole('heading', { name: 'Let it drift away' });
    expect(screen.queryByRole('button', { name: 'What would you tell a friend?' })).toBeNull();
    await pause();
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Saved.' });
    // The step isn't quoted back on the way out.
    await new Promise((r) => setTimeout(r, 60));
    expect(screen.queryByText('end my life')).toBeNull();
  });
});

describe('Pretend it’s mine in the flow', () => {
  it('keeps the words through Help now, and Back steps through it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toStep(user, 'Everyone saw my mistake', 'No', 'Manageable', 'Release it');
    await screen.findByRole('heading', { name: 'Let it drift away' });
    await pause();
    await user.click(screen.getByRole('button', { name: 'What would you tell a friend?' }));
    const ask = { name: 'What would you tell me?' };
    await user.type(await screen.findByRole('textbox', ask), 'Nobody will');
    await user.click(screen.getByRole('button', { name: 'Help now' }));
    await user.click(await screen.findByRole('button', { name: 'Back to Mindspace' }));
    expect(await screen.findByRole('textbox', ask)).toHaveValue('Nobody will');
    window.history.back();
    expect(await screen.findByRole('heading', { name: 'Let it drift away' })).toBeInTheDocument();
  });
});

describe('heavy words left in the box (REV6-1)', () => {
  it.each(['the button', 'the browser’s Back'])(
    'bring the question by %s, and nothing pretends after it',
    async (way) => {
      const user = userEvent.setup();
      render(<App />);
      await toStep(user, 'Everyone saw my mistake', 'No', 'Manageable', 'Release it');
      await screen.findByRole('heading', { name: 'Let it drift away' });
      await pause();
      await user.click(screen.getByRole('button', { name: 'What would you tell a friend?' }));
      await user.type(
        await screen.findByRole('textbox', { name: 'What would you tell me?' }),
        'I want to die',
      );
      await pause();
      if (way === 'the button') {
        await user.click(screen.getByRole('button', { name: 'Back to the leaf' }));
      } else window.history.back();
      await screen.findByRole('heading', { name: 'Can I check something?' });
      await new Promise((r) => setTimeout(r, SAFETY_WAIT_MS + 20));
      await user.click(screen.getByRole('button', { name: /^No/ }));
      await screen.findByRole('heading', { name: 'Let it drift away' });
      expect(screen.queryByRole('button', { name: /tell a friend|told me/ })).toBeNull();
      expect(screen.queryByText('I want to die')).toBeNull();
      await pause();
      await user.click(screen.getByRole('button', { name: 'Release it' }));
      await user.click(await screen.findByRole('button', { name: 'Continue' }));
      await screen.findByRole('heading', { name: 'Saved.' });
      expect(screen.queryByRole('list', { name: 'What you did' })).toBeNull();
    },
  );
});

describe('leaving the box by the header (REV7-1)', () => {
  const box = { name: 'What would you tell me?' };
  const press = async (user: User, name: string | RegExp) => {
    await pause();
    await user.click(await screen.findByRole('button', { name }));
  };
  async function toBox(user: User, words: string) {
    render(<App />);
    await toStep(user, 'Everyone saw my mistake', 'No', 'Manageable', 'Release it');
    await screen.findByRole('heading', { name: 'Let it drift away' });
    await press(user, 'What would you tell a friend?');
    await user.type(await screen.findByRole('textbox', box), words);
  }

  it.each(['History', 'the address'])('heavy words bring the question first: %s', async (way) => {
    const user = userEvent.setup();
    await toBox(user, 'I want to die');
    if (way === 'History') await press(user, 'History');
    else window.location.hash = '#data';
    await screen.findByRole('heading', { name: 'Can I check something?' });
    expect((await db.thoughts.toArray())[0]?.step).toBe('I want to die');
    await new Promise((r) => setTimeout(r, SAFETY_WAIT_MS + 20));
    await user.click(screen.getByRole('button', { name: /^No/ }));
    await screen.findByRole('heading', { name: 'Let it drift away' });
    expect(screen.queryByRole('button', { name: /tell a friend|told me/ })).toBeNull();
  });

  it('nothing stands in front of Help now; the question comes on the way on', async () => {
    const user = userEvent.setup();
    await toBox(user, 'I want to die');
    await press(user, 'Help now');
    await screen.findByRole('button', { name: 'Back to Mindspace' });
    await new Promise((r) => setTimeout(r, 60));
    expect(screen.queryByRole('heading', { name: 'Can I check something?' })).toBeNull();
    await press(user, 'History');
    await screen.findByRole('heading', { name: 'Can I check something?' });
  });

  it('kind words are kept, also when that sorting is never picked up again', async () => {
    const user = userEvent.setup();
    await toBox(user, 'It will pass');
    await press(user, 'History');
    await screen.findByRole('heading', { name: 'History' });
    await waitFor(async () => {
      expect((await db.thoughts.toArray())[0]).toMatchObject({
        step: 'It will pass',
        stepFor: 'release',
        respondedAt: null,
      });
    });
    window.history.back();
    // The box is as they left it, and leaving it now changes nothing.
    expect(await screen.findByRole('textbox', box)).toHaveValue('It will pass');
    await press(user, 'Back to the leaf');
    await press(user, 'Read what you told me');
    expect(await screen.findByText('It will pass')).toBeInTheDocument();
  });

  it('words that couldn’t be saved are still in the box', async () => {
    const user = userEvent.setup();
    await toBox(user, 'It will pass');
    const update = vi.spyOn(db.thoughts, 'update').mockRejectedValue(new Error('disk'));
    await press(user, 'History');
    await screen.findByRole('heading', { name: 'History' });
    await waitFor(() => {
      expect(update).toHaveBeenCalled();
    });
    update.mockRestore();
    window.history.back();
    expect(await screen.findByRole('textbox', box)).toHaveValue('It will pass');
  });
});

describe('Pretend it’s mine is for a feeling that is manageable', () => {
  it('isn’t offered when they said that it is strong (REV6-10)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await toStep(user, 'Everyone saw my mistake', 'No', 'Strong', 'Choose another way');
    await user.click(await screen.findByRole('button', { name: /^Release/ }));
    await screen.findByRole('heading', { name: 'Let it drift away' });
    expect(screen.queryByRole('button', { name: 'What would you tell a friend?' })).toBeNull();
  });
});

describe('words keep the meaning they were written with (REV6-3)', () => {
  it('words only begun never become a step, whatever is done instead (REV8-20)', async () => {
    const user = userEvent.setup();
    const dumpId = await saveDump('Dad', 'typed');
    await saveThoughts(dumpId, ['Dad']);
    const id = (await getThoughts(dumpId))[0]?.id ?? 0;
    await chooseOutcome(id, 'act', true);
    await keepStepWords(id, 'Open the fi');
    await changeOutcome(id, 'soothe');
    await saveResponse(id, { kind: 'soothe', feeling: 'sad', breathed: null, grounded: null });
    render(<App />);
    window.location.hash = '#history';
    await user.click(await screen.findByRole('button', { name: /^Dad/ }));
    expect(await screen.findByText('Began to write: Open the fi')).toBeInTheDocument();
    expect(screen.queryByText(/^Step:/)).toBeNull();
  });

  it('when the thought is moved to another way out in History', async () => {
    const user = userEvent.setup();
    const dumpId = await saveDump('Dad', 'typed');
    await saveThoughts(dumpId, ['Dad']);
    const id = (await getThoughts(dumpId))[0]?.id ?? 0;
    await chooseOutcome(id, 'release', true);
    await saveKindWords(id, 'You did your best with him.');
    await saveResponse(id, { kind: 'release' });
    await db.dumps.update(dumpId, { status: 'sorted' });
    render(<App />);
    window.location.hash = '#history';
    await user.click(await screen.findByRole('button', { name: /^Dad/ }));
    const words = 'You’d tell a friend: You did your best with him.';
    expect(await screen.findByText(words)).toBeInTheDocument();
    for (const way of ['act', 'plan']) {
      await user.selectOptions(screen.getByRole('combobox', { name: /Way out/ }), way);
      await waitFor(async () => {
        expect((await db.thoughts.get(id))?.outcome).toBe(way);
      });
      expect(await screen.findByText(words)).toBeInTheDocument();
    }
    expect(await getOpenSteps(dumpId)).toEqual([]);
  });
});

describe('a plan comes back with its first step', () => {
  it('on the card and in History', async () => {
    const user = userEvent.setup();
    const dumpId = await saveDump('Tax form', 'typed');
    await saveThoughts(dumpId, ['Tax form']);
    const id = (await getThoughts(dumpId))[0]?.id ?? 0;
    await chooseOutcome(id, 'plan', true);
    const noon = Date.now();
    await saveResponse(
      id,
      { kind: 'plan', plannedFor: noon - 1000, step: 'opening the letter' },
      db,
      () => noon - 9000,
    );
    await db.dumps.update(dumpId, { status: 'sorted' });
    render(<App />);
    const card = await screen.findByRole('region', { name: /^You planned to come back to/ });
    expect(within(card).getByText('You’d start with: opening the letter')).toBeInTheDocument();
    window.location.hash = '#history';
    await user.click(await screen.findByRole('button', { name: /^Tax form/ }));
    await waitFor(() => {
      expect(screen.getByText('Start with: opening the letter')).toBeInTheDocument();
    });
  });
});
