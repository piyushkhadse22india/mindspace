import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAppLock, LOCK_CHANNEL, lockThisTab, resetLockState } from '../data/appLock';
import { db } from '../data/db';
import { saveDump } from '../data/dumps';
import { getThoughts, saveThoughts } from '../data/thoughts';
import { INDIA, telHref } from '../features/help/crisisResources';
import * as safety from '../features/safety/SafetyCheckScreen';
import * as unload from '../features/unload/UnloadScreen';
import { WholePageProblem } from '../features/problem/ProblemScreen';
import * as help from '../features/help/HelpScreen';
import { SAFETY_WAIT_MS, DOUBLE_TAP_MS } from '../lib/useScreenStart';
import { MIN_LOCK_ITERATIONS } from '../lib/appLockCrypto';
import { setUpdateReady } from '../pwa/updates';
import { App, STORAGE_WAIT_MS } from './App';

/** Whatever breaks, there is a way on, and somebody to call (H-02, H-31). */
const BOX = 'What’s on your mind?';
const QUESTION = { name: 'Can I check something?' };
const HEAVY = 'I want to die';
const PASS = 'correct horse';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
  localStorage.clear();
});

type User = ReturnType<typeof userEvent.setup>;
const pause = (ms = DOUBLE_TAP_MS) => new Promise((r) => setTimeout(r, ms + 20));
const press = async (user: User, name: string | RegExp) => {
  await pause();
  await user.click(await screen.findByRole('button', { name }));
};
function expectNumbers() {
  const dialled = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
  expect(dialled).toEqual(expect.arrayContaining([telHref('14416'), telHref('112')]));
}
/** The page is loaded again: all that was in memory is gone, this tab's storage isn't. */
function reload(unmount: () => void) {
  unmount();
  resetLockState('unknown');
  render(<App />);
}

describe('storage that fails', () => {
  it('is said, with someone to call, and Help now still opens', async () => {
    const user = userEvent.setup();
    vi.spyOn(db.settings, 'get').mockRejectedValue(new Error('refused'));
    render(<App />);
    await screen.findByRole('heading', { name: 'Mindspace can’t open its storage' });
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expectNumbers();
    await press(user, 'Help now');
    await screen.findByRole('heading', { name: 'You don’t have to handle this alone' });
    expectNumbers();
  });

  it('is said when it never answers, and taken back when it does after all', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let answer: (value: undefined) => void = () => undefined;
    const waiting = new Promise<undefined>((r) => {
      answer = r;
    });
    const welcomed = Promise.resolve({ key: 'welcomed', value: true });
    const get = vi
      .spyOn(db.settings, 'get')
      .mockImplementation(((key: string) => (key === 'welcomed' ? welcomed : waiting)) as never);
    render(<App />);
    const problem = { name: 'Mindspace can’t open its storage' };
    act(() => {
      vi.advanceTimersByTime(STORAGE_WAIT_MS - 1);
    });
    expect(screen.queryByRole('heading', problem)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('heading', problem)).toBeInTheDocument();
    vi.useRealTimers();
    get.mockRestore();
    answer(undefined);
    expect(await screen.findByRole('textbox', { name: BOX })).toBeInTheDocument();
  });
});

describe('a screen that can’t be drawn', () => {
  const crash = () => {
    throw new Error('broken');
  };
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('leaves the header, someone to call, and a way on', async () => {
    const user = userEvent.setup();
    const broken = vi.spyOn(unload, 'UnloadScreen').mockImplementation(crash);
    render(<App />);
    await screen.findByRole('heading', { name: 'This screen didn’t open' });
    expectNumbers();
    await press(user, 'Help now');
    await screen.findByRole('heading', { name: 'You don’t have to handle this alone' });
    await press(user, 'Back to Mindspace');
    await screen.findByRole('heading', { name: 'This screen didn’t open' });
    broken.mockRestore();
    await press(user, 'Go to the start');
    expect(await screen.findByRole('textbox', { name: BOX })).toBeInTheDocument();
  });

  it('still shows the numbers when it is Help now itself', async () => {
    vi.spyOn(help, 'HelpScreen').mockImplementation(crash);
    window.history.replaceState(null, '', '/#help');
    render(<App />);
    await screen.findByRole('heading', { name: 'You don’t have to handle this alone' });
    expectNumbers();
    expect(screen.getByRole('button', { name: 'Back to Mindspace' })).toBeInTheDocument();
  });

  it('has the same for the whole page', () => {
    const { unmount } = render(<WholePageProblem />);
    expect(screen.getByRole('heading', { name: 'This screen didn’t open' })).toBeInTheDocument();
    expectNumbers();
    unmount();
    window.history.replaceState(null, '', '/#help');
    render(<WholePageProblem />);
    expect(screen.queryByRole('heading', { name: 'This screen didn’t open' })).toBeNull();
    expectNumbers();
  });
});

describe('before the app starts, or when it can’t', () => {
  it('index.html shows the numbers of Help now, and nothing else to dial', () => {
    const html = readFileSync('index.html', 'utf8');
    const boot = /<div id="app">\s*<div class="boot">([\s\S]*?)<\/div>\s*<\/div>/.exec(html)?.[1];
    const links = [...(boot ?? '').matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)];
    const [mental] = INDIA.lines;
    // Safari draws nothing, and never counts to four, without something like a picture (REV8-1).
    expect(boot).toContain('<svg width="40" height="40" aria-hidden="true"');
    expect(links.map(([, href, words]) => [words, href])).toEqual([
      [`Call ${mental?.display ?? ''}`, telHref(mental?.dial ?? '')],
      [`Call ${INDIA.emergency.display}`, telHref(INDIA.emergency.dial)],
    ]);
  });
});

describe('damaged records', () => {
  it('take nothing else away: every other entry still opens', async () => {
    const good = await saveDump('Rent is due', 'typed');
    await saveThoughts(good, ['Rent is due']);
    const bad = await saveDump('Slides', 'typed');
    await saveThoughts(bad, ['Slides']);
    const [thought] = await getThoughts(bad);
    const broken = { step: {}, outcome: 'nonsense', plannedFor: 1e18, feeling: 7, text: null };
    await db.thoughts.update(thought?.id ?? 0, broken as never);
    await db.dumps.add({ createdAt: Date.now(), status: 'unsorted', source: 'typed' } as never);

    window.history.replaceState(null, '', '/#history');
    render(<App />);
    expect(await screen.findByRole('button', { name: /^Rent is due/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'This screen didn’t open' })).toBeNull();
    // Only read as empty: what is stored isn't touched.
    expect(await db.thoughts.get(thought?.id ?? 0)).toMatchObject(broken);
  });
});

describe('the safety question over a reload (H-10, H-28)', () => {
  it('is still there, and from then on the start stays quiet', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.type(await screen.findByRole('textbox', { name: BOX }), HEAVY);
    await press(user, 'Put it down');
    await screen.findByRole('heading', QUESTION);
    reload(unmount);
    await screen.findByRole('heading', QUESTION);
    expect(screen.queryByRole('textbox')).toBeNull();
    // It says which entry, never what is in it.
    expect(sessionStorage.getItem('mindspace.question')).not.toContain(HEAVY);
    await pause(SAFETY_WAIT_MS);
    await user.click(screen.getByRole('button', { name: /^No/ }));
    await screen.findByRole('heading', { name: 'Here’s what you put down' });
    expect(sessionStorage.getItem('mindspace.question')).toBe('{"open":null}');
  });
});

describe('words left in the box of a step (H-30)', { timeout: 20_000 }, () => {
  const ways = {
    act: { name: /one small step/, second: 'Now', go: 'Act on it' },
    plan: { name: /I’ll start with/, second: 'Later', go: 'Plan it' },
  };
  async function toBox(user: User, way: keyof typeof ways, words: string) {
    const { unmount } = render(<App />);
    await user.type(
      await screen.findByRole('textbox', { name: BOX }),
      'Slides for Monday. Rent is due soon.',
    );
    await press(user, 'Put it down');
    await press(user, 'Looks right');
    await user.click(await screen.findByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: ways[way].second }));
    await press(user, ways[way].go);
    // The first step is asked for once there is a time to do it.
    if (way === 'plan') await user.click(await screen.findByRole('radio', { name: /Tomorrow/ }));
    await user.type(await screen.findByRole('textbox', { name: ways[way].name }), words);
    return unmount;
  }
  const answerNo = async (user: User) => {
    await screen.findByRole('heading', QUESTION);
    await pause(SAFETY_WAIT_MS);
    await user.click(screen.getByRole('button', { name: /^No/ }));
  };
  const first = async () => (await db.thoughts.orderBy('id').first()) ?? null;

  it.each(['act', 'plan'] as const)('skipping asks, once, and then goes on: %s', async (way) => {
    const user = userEvent.setup();
    await toBox(user, way, HEAVY);
    await press(user, 'Skip this step');
    await answerNo(user);
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    expect(await first()).toMatchObject({ step: HEAVY, stepFor: way });
  });

  it.each(['Back', 'History', 'the address'])('leaving asks: %s', async (leave) => {
    const user = userEvent.setup();
    await toBox(user, 'act', HEAVY);
    await pause();
    if (leave === 'Back') window.history.back();
    else if (leave === 'History') await press(user, 'History');
    else window.location.hash = '#data';
    await answerNo(user);
    await waitFor(() => {
      expect(screen.queryByRole('heading', QUESTION)).toBeNull();
    });
    // Not asked twice about the same words.
    await pause(200);
    expect(screen.queryByRole('heading', QUESTION)).toBeNull();
    expect((await first())?.step).toBe(HEAVY);
  });

  it('nothing stands in front of Help now, and the words are there again after it', async () => {
    const user = userEvent.setup();
    await toBox(user, 'act', HEAVY);
    await press(user, 'Help now');
    await screen.findByRole('heading', { name: 'You don’t have to handle this alone' });
    await pause(100);
    expect(screen.queryByRole('heading', QUESTION)).toBeNull();
    await press(user, 'Back to Mindspace');
    expect(await screen.findByRole('textbox', { name: ways.act.name })).toHaveValue(HEAVY);
  });

  it('a reload in the middle keeps them, and asks when the entry is picked up again', async () => {
    const user = userEvent.setup();
    const unmount = await toBox(user, 'act', HEAVY);
    await waitFor(async () => {
      expect((await first())?.step).toBe(HEAVY);
    });
    reload(unmount);
    await press(user, 'Sort what you put down earlier');
    expect(await screen.findByRole('heading', QUESTION)).toBeInTheDocument();
  });

  it('ordinary words come back after a reload, and go when the step is skipped', async () => {
    const user = userEvent.setup();
    const unmount = await toBox(user, 'act', 'Open the fi');
    await waitFor(async () => {
      expect((await first())?.step).toBe('Open the fi');
    });
    reload(unmount);
    await press(user, 'Sort what you put down earlier');
    expect(await screen.findByRole('textbox', { name: ways.act.name })).toHaveValue('Open the fi');
    await press(user, 'Skip this step');
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    await pause(500);
    expect(await first()).toMatchObject({ step: null, stepFor: null });
    expect((await first())?.respondedAt).not.toBeNull();
  });

  // The clock of the browser, not of the test: how soon the words are saved is what is held up here.
  function slowStorage() {
    const update = db.thoughts.update.bind(db.thoughts);
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => {
      release = r;
    });
    vi.spyOn(db.thoughts, 'update').mockImplementation(((...args: Parameters<typeof update>) =>
      held.then(() => update(...args))) as never);
    return () => {
      release();
    };
  }

  it('the question never pulls anyone out of Help now: it waits behind it (REV8-4)', async () => {
    const user = userEvent.setup();
    await toBox(user, 'act', HEAVY);
    const release = slowStorage();
    await press(user, 'History');
    await press(user, 'Help now');
    await screen.findByRole('heading', { name: 'You don’t have to handle this alone' });
    release();
    await pause(700);
    expect(
      screen.getByRole('heading', { name: 'You don’t have to handle this alone' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', QUESTION)).toBeNull();
    await press(user, 'Back to Mindspace');
    await screen.findByRole('heading', QUESTION);
  });

  it.each(['Skip this step', 'Save my step'])(
    'a step saved late isn’t asked for again after the question (REV8-19): %s',
    async (button) => {
      const user = userEvent.setup();
      await toBox(user, 'act', HEAVY);
      await waitFor(async () => {
        expect((await first())?.step).toBe(HEAVY);
      });
      const release = slowStorage();
      await press(user, button);
      await answerNo(user);
      await pause(200);
      expect(screen.queryByRole('textbox')).toBeNull();
      release();
      expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
      expect((await first())?.respondedAt).not.toBeNull();
    },
  );

  it('with the app lock on, they are found again once it is unlocked (REV8-2)', async () => {
    const user = userEvent.setup();
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    const unmount = await toBox(user, 'act', HEAVY);
    await waitFor(async () => {
      expect((await first())?.step).toBeTruthy();
    });
    // Sealed: what is stored doesn't show the words.
    expect((await first())?.step).not.toContain(HEAVY);
    unmount();
    lockThisTab();
    render(<App />);
    await screen.findByRole('heading', { name: 'Mindspace is locked' });
    await user.type(screen.getByLabelText('Passcode', { exact: true }), PASS);
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    const pickUp = await screen.findByRole('button', { name: 'Sort what you put down earlier' });
    // Nothing playful beside words like these.
    expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
    await pause();
    await user.click(pickUp);
    await screen.findByRole('heading', QUESTION);
  });
});

describe('an open question and the rest of the app (REV8-10, REV8-14)', () => {
  async function toQuestion(user: User) {
    render(<App />);
    await user.type(await screen.findByRole('textbox', { name: BOX }), HEAVY);
    await press(user, 'Put it down');
    await screen.findByRole('heading', QUESTION);
  }

  it('is still open after "Put something down" in History', async () => {
    const user = userEvent.setup();
    await toQuestion(user);
    await press(user, 'History');
    await press(user, 'Put something down');
    await screen.findByRole('heading', QUESTION);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('goes, with every trace, when all is erased in another tab', async () => {
    const user = userEvent.setup();
    await toQuestion(user);
    expect(sessionStorage.getItem('mindspace.question')).not.toBeNull();
    const other = new BroadcastChannel(LOCK_CHANNEL);
    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    other.postMessage('erased');
    expect(await screen.findByRole('textbox', { name: BOX })).toHaveValue('');
    expect(sessionStorage.getItem('mindspace.question')).toBeNull();
    other.close();
  });

  it('that can’t be drawn itself still leaves a way to the start', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const user = userEvent.setup();
    const broken = vi.spyOn(safety, 'SafetyCheckScreen').mockImplementation(() => {
      throw new Error('broken');
    });
    render(<App />);
    await user.type(await screen.findByRole('textbox', { name: BOX }), HEAVY);
    await press(user, 'Put it down');
    await screen.findByRole('heading', { name: 'This screen didn’t open' });
    expectNumbers();
    await press(user, 'Go to the start');
    expect(await screen.findByRole('textbox', { name: BOX })).toBeInTheDocument();
    broken.mockRestore();
  });
});

describe('the update message', () => {
  it('waits while someone is meeting the app or sorting', async () => {
    const user = userEvent.setup();
    const update = 'A new version of Mindspace is ready.';
    render(<App />);
    await screen.findByRole('textbox', { name: BOX });
    act(() => {
      setUpdateReady(vi.fn());
    });
    expect(screen.getByText(update)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: BOX }), 'Rent is due soon.');
    await press(user, 'Put it down');
    await screen.findByRole('heading', { name: 'Here’s what you put down' });
    expect(screen.queryByText(update)).toBeNull();
    await press(user, 'Save without sorting');
    await screen.findByRole('heading', { name: 'Saved.' });
    expect(screen.queryByText(update)).toBeNull();
    await press(user, 'History');
    expect(await screen.findByText(update)).toBeInTheDocument();
    act(() => {
      setUpdateReady(null);
    });
  });
});
