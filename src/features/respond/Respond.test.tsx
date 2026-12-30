import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { setWorryTime } from '../../data/settings';
import { chooseOutcome, getThoughts, saveThoughts } from '../../data/thoughts';
import { CALENDAR_TITLE } from '../../domain/calendar';
import { RELEASE_START, releaseBack } from '../../domain/release';
import type { Outcome } from '../../domain/routing';
import { SOOTHE_START, sootheBack } from '../../domain/soothe';
import { DOUBLE_TAP_MS } from '../../lib/useScreenStart';
import { RespondStep } from './RespondStep';

interface HarnessProps {
  outcome: Outcome;
  thoughtId: number;
  thought: string;
  onDone: () => void;
  onSkip: () => void;
  onSafetyQuestion?: () => void;
  mayPretend?: boolean;
  partly?: boolean;
  /** A button that takes "Pretend it’s mine" away while it is open. */
  changes?: boolean;
}

/** Holds Soothe's place the way the app's flow does; "Browser back" is the reducer's Back. */
function Harness({ changes = false, ...props }: HarnessProps) {
  const [changed, setChanged] = useState(false);
  const onNotTheirs = changes
    ? () => {
        setChanged(true);
      }
    : null;
  const [soothe, setSoothe] = useState(SOOTHE_START);
  const [release, setRelease] = useState(RELEASE_START);
  const [said, setSaid] = useState('');
  const [words, setWords] = useState('');
  return (
    <>
      <RespondStep
        mayPretend
        partly={false}
        onSafetyQuestion={vi.fn()}
        {...props}
        {...(changed ? { mayPretend: false } : {})}
        words={words}
        onWords={setWords}
        stored=""
        soothe={soothe}
        onSoothe={setSoothe}
        release={release}
        onRelease={setRelease}
        onReleaseWords={setRelease}
        said={said}
        onSaid={setSaid}
      />
      {onNotTheirs && (
        <button type="button" onClick={onNotTheirs}>
          Something changed
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setSoothe((place) => sootheBack(place) ?? place);
          setRelease((place) => releaseBack(place) ?? place);
        }}
      >
        Browser back
      </button>
    </>
  );
}

/** Long enough that the next press is a new one, not half of a double tap. */
const pause = () => new Promise((r) => setTimeout(r, DOUBLE_TAP_MS + 20));

async function setup(outcome: Outcome, more: Partial<HarnessProps> = {}) {
  const dumpId = await saveDump('Slides for Monday', 'typed');
  await saveThoughts(dumpId, ['Slides for Monday']);
  const [t] = await getThoughts(dumpId);
  if (t?.id === undefined) throw new Error('no thought');
  await chooseOutcome(t.id, outcome, true);
  const onDone = vi.fn();
  const onSkip = vi.fn();
  const onSafetyQuestion = vi.fn();
  render(
    <Harness
      outcome={outcome}
      thoughtId={t.id}
      thought={t.text}
      onDone={onDone}
      onSkip={onSkip}
      onSafetyQuestion={onSafetyQuestion}
      {...more}
    />,
  );
  return { id: t.id, onDone, onSkip, onSafetyQuestion };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Act', () => {
  it('saves one small step', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('act');
    expect(screen.getByRole('heading', { name: 'One small step' })).toHaveFocus();
    // One verb end to end: the step's button repeats the suggestion's (UX-24).
    const save = screen.getByRole('button', { name: 'Save my step' });
    expect(save).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: /one small step/ }), 'Open the file');
    await user.click(screen.getByRole('checkbox', { name: 'I’ve already done it' }));
    await user.click(save);
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({ step: 'Open the file', stepDone: true });
  });

  it('"Skip this step" saves nothing itself and hands over to the flow (UX-25)', async () => {
    const user = userEvent.setup();
    const { id, onDone, onSkip } = await setup('act');
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Skip this step' }));
    expect(onSkip).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();
    expect((await db.thoughts.get(id))?.respondedAt).toBeNull();
  });

  it('puts the main button first, so it is the first stop after the field', async () => {
    await setup('act');
    const dock = document.querySelector<HTMLElement>('.action-dock');
    if (!dock) throw new Error('no dock');
    const buttons = within(dock).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Save my step', 'Skip this step']);
    // One main button; skipping is a link.
    expect(buttons[0]).toHaveClass('primary');
    expect(buttons[1]).toHaveClass('link');
  });

  it('a double tap saves once and moves on once (QA-2)', async () => {
    const user = userEvent.setup();
    const { onDone } = await setup('act');
    await user.type(screen.getByRole('textbox', { name: /one small step/ }), 'Open the file');
    await user.dblClick(screen.getByRole('button', { name: 'Save my step' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe('Plan', () => {
  it('saves a quick-pick time and offers a calendar file without the thought', async () => {
    const user = userEvent.setup();
    const created: Blob[] = [];
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: (b: Blob) => {
        created.push(b);
        return 'blob:test';
      },
      revokeObjectURL: vi.fn(),
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { id, onDone } = await setup('plan');

    await user.click(screen.getByRole('radio', { name: 'Tomorrow morning' }));
    expect(screen.getByText(/^Tomorrow at/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /add it to my calendar/ }));
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    const saved = await db.thoughts.get(id);
    const planned = new Date(saved?.plannedFor ?? 0);
    expect([planned.getHours(), planned.getMinutes()]).toEqual([9, 0]);
    expect(click).toHaveBeenCalledOnce();
    const ics = await created[0]?.text();
    expect(ics).toContain(`SUMMARY:${CALENDAR_TITLE}`);
    expect(ics).not.toContain('Slides');
    vi.unstubAllGlobals();
  });

  it('accepts a custom future time and refuses a past one', async () => {
    const user = userEvent.setup();
    const { id } = await setup('plan');
    await user.click(screen.getByRole('radio', { name: 'Pick a time' }));
    const input = screen.getByLabelText('Date and time');
    await user.type(input, '2020-01-01T10:00');
    const message = screen.getByText('Choose a time that hasn’t passed yet.');
    // The field says it's invalid and points at the message (A11Y-7).
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Choose a time that hasn’t passed yet.');
    expect(message).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('button', { name: 'Save my plan' })).toBeDisabled();
    await user.clear(input);
    await user.type(input, '2099-05-04T18:30');
    expect(input).toHaveAttribute('aria-invalid', 'false');
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));
    expect((await db.thoughts.get(id))?.plannedFor).toBe(new Date(2099, 4, 4, 18, 30).getTime());
  });
});

describe('Plan: time moves on while the screen is open (QA-15)', () => {
  it('shows the new time instead of saving one the person did not see', async () => {
    const user = userEvent.setup();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 18, 59));
    const { id, onDone } = await setup('plan');
    await user.click(screen.getByRole('radio', { name: 'This evening' }));
    expect(screen.getByText(/^Today at/)).toBeInTheDocument();
    vi.setSystemTime(new Date(2026, 11, 16, 19, 2));
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));
    expect(await screen.findByText(/^Tomorrow at/)).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    expect((await db.thoughts.get(id))?.plannedFor).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(new Date((await db.thoughts.get(id))?.plannedFor ?? 0).getDate()).toBe(17);
  });
});

describe('Soothe', () => {
  const notice = 'Notice what’s around you';

  it('asks for the feeling first: one tap names it and moves on', async () => {
    const user = userEvent.setup();
    await setup('soothe');
    expect(screen.getByRole('heading', { name: 'What are you feeling?' })).toHaveFocus();
    const chips = within(screen.getByRole('group', { name: 'What are you feeling?' }));
    expect(chips.getAllByRole('button')).toHaveLength(13);
    expect(screen.queryByRole('button', { name: 'Breathe for a minute' })).toBeNull();
    await user.click(chips.getByRole('button', { name: 'Overwhelmed' }));
    expect(screen.getByRole('heading', { name: 'Now let your body settle' })).toHaveFocus();
    expect(screen.getByText(/^Feeling overwhelmed\./)).toBeInTheDocument();
  });

  it('offers two equal choices, each with a picture and a hint', async () => {
    const user = userEvent.setup();
    await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Not sure' }));
    const group = screen.getByRole('group', { name: 'Pick whichever sounds easier.' });
    const breathe = within(group).getByRole('button', { name: 'Breathe for a minute' });
    const ground = within(group).getByRole('button', { name: notice });
    // Same look, neither the default; each says what it is.
    expect(breathe.className).toBe(ground.className);
    expect(breathe).toHaveAccessibleDescription('Slow breaths: in for 4, out for 6.');
    expect(ground).toHaveAccessibleDescription('5 things you see, 4 you feel, 3 you hear…');
    for (const card of [breathe, ground]) {
      expect(card.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    }
    // Nothing has been named or tried, so there is nothing to finish yet; skipping is there.
    expect(screen.queryByRole('button', { name: 'Finish here' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Skip this step' })).toBeInTheDocument();
  });

  it('names a feeling, breathes for a minute and saves both', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    // Fake only the clock and interval the breathing timer uses; the database needs real timers.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    await user.click(screen.getByRole('button', { name: 'Overwhelmed' }));
    await user.click(screen.getByRole('button', { name: 'Breathe for a minute' }));

    expect(screen.getByRole('heading', { name: 'Breathe along' })).toHaveFocus();
    expect(screen.getByText('Breathe in')).toBeInTheDocument();
    expect(screen.getByText('Breathe gently. Stop if you feel dizzy.')).toBeInTheDocument();
    // The companion is the guide: it grows on the in-breath and settles on the out-breath.
    const guide = () => document.querySelector('.breath-companion');
    expect(guide()).toHaveClass('in');
    expect(guide()?.querySelector('svg')).toHaveAttribute('data-mood', 'calm');
    // A drawing, not something to touch: it guides the breath here.
    expect(guide()?.querySelector('button')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(4_500);
    });
    expect(screen.getByText('Breathe out')).toBeInTheDocument();
    expect(guide()).toHaveClass('out');
    act(() => {
      vi.advanceTimersByTime(56_000);
    });
    expect(screen.getByText('That’s a minute.')).toBeInTheDocument();
    // Real timers again, so waitFor can poll while the save completes.
    vi.useRealTimers();
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({
      feeling: 'overwhelmed',
      breathed: true,
      grounded: null,
    });
  });

  it('shows a ring that fills, never a countdown', async () => {
    const user = userEvent.setup();
    await setup('soothe');
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    await user.click(screen.getByRole('button', { name: 'Not sure' }));
    await user.click(screen.getByRole('button', { name: 'Breathe for a minute' }));
    const left = () =>
      Number(document.querySelector('.breath-ring-fill')?.getAttribute('stroke-dashoffset'));
    const start = left();
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(start).toBeGreaterThan(0.95);
    expect(left()).toBeCloseTo(0.75, 1);
    expect(screen.queryByText(/second/)).toBeNull();
    // For screen readers it moves once per breath, not four times a second.
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '17');
  });

  it('with reduced motion, the ring moves only once per breath', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const user = userEvent.setup();
    await setup('soothe');
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    await user.click(screen.getByRole('button', { name: 'Not sure' }));
    await user.click(screen.getByRole('button', { name: 'Breathe for a minute' }));
    const offset = () =>
      document.querySelector('.breath-ring-fill')?.getAttribute('stroke-dashoffset');
    act(() => {
      vi.advanceTimersByTime(9_000);
    });
    expect(offset()).toBe('1');
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    const afterOne = offset();
    expect(Number(afterOne)).toBeCloseTo(5 / 6, 3);
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(offset()).toBe(afterOne);
    vi.unstubAllGlobals();
  });

  it.each([
    ['Breathe for a minute', { breathed: false, grounded: null }],
    [notice, { breathed: null, grounded: false }],
  ])('Stop in "%s" returns to the two choices; finishing there saves it', async (name, saved) => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Anxious' }));
    await user.click(screen.getByRole('button', { name }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByRole('heading', { name: 'Now let your body settle' })).toHaveFocus();
    expect(onDone).not.toHaveBeenCalled();
    expect((await db.thoughts.get(id))?.respondedAt).toBeNull();
    expect(screen.getByRole('button', { name: 'Finish here' })).toHaveClass('primary');

    // A double tap saves once and moves on once (QA-2).
    await user.dblClick(screen.getByRole('button', { name: 'Finish here' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    await pause();
    expect(onDone).toHaveBeenCalledOnce();
    expect(await db.thoughts.get(id)).toMatchObject({ feeling: 'anxious', ...saved });
  });

  it('Back from an exercise returns to the choices, then to the feeling, still chosen', async () => {
    const user = userEvent.setup();
    const { onDone, onSkip } = await setup('soothe');
    const back = screen.getByRole('button', { name: 'Browser back' });
    await user.click(screen.getByRole('button', { name: 'Sad' }));
    await user.click(screen.getByRole('button', { name: 'Breathe for a minute' }));
    await user.click(back);
    expect(screen.getByRole('heading', { name: 'Now let your body settle' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: notice }));
    await user.click(back);
    expect(screen.getByRole('heading', { name: 'Now let your body settle' })).toHaveFocus();
    await user.click(back);
    expect(screen.getByRole('heading', { name: 'What are you feeling?' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Sad' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Not sure' }));
    // Something was tried, so the one way on keeps it: no "Skip" beside it that would not.
    expect(screen.queryByRole('button', { name: 'Skip this step' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Finish here' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('can finish with only the feeling named', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Lonely' }));
    await user.click(screen.getByRole('button', { name: 'Finish here' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({
      feeling: 'lonely',
      breathed: null,
      grounded: null,
    });
  });
});

describe('Soothe: 5-4-3-2-1 grounding (F3)', () => {
  const steps = [
    '5 things you can see',
    '4 things you can feel',
    '3 things you can hear',
    '2 things you can smell',
    '1 thing you can taste',
  ];

  async function open(user: ReturnType<typeof userEvent.setup>, feeling = 'Not sure') {
    const result = await setup('soothe');
    await user.click(screen.getByRole('button', { name: feeling }));
    await user.click(screen.getByRole('button', { name: 'Notice what’s around you' }));
    return result;
  }

  it('walks all five senses, one per screen, and saves grounded with the feeling', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await open(user, 'Anxious');

    for (const [i, title] of steps.entries()) {
      // Focus lands on each step's heading; the live region says where we are.
      expect(screen.getByRole('heading', { name: title })).toHaveFocus();
      expect(screen.getByText(`Step ${String(i + 1)} of 5`)).toHaveAttribute('aria-live', 'polite');
      // The thought itself stays out of view: this is about the room, not the worry.
      expect(screen.queryByText('Slides for Monday')).toBeNull();
      const count = 5 - i;
      const dots = within(screen.getByRole('group', { name: /Tap a dot/ })).getAllByRole('button');
      expect(dots).toHaveLength(count);
      expect(onDone).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: i === 4 ? 'Done' : 'Next' }));
      await pause();
    }

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({
      feeling: 'anxious',
      breathed: null,
      grounded: true,
    });
  });

  it('dots are optional toggles for counting, with no typing anywhere', async () => {
    const user = userEvent.setup();
    await open(user);
    expect(screen.queryByRole('textbox')).toBeNull();
    const first = screen.getByRole('button', { name: 'Thing 1' });
    expect(first).toHaveAttribute('aria-pressed', 'false');
    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'true');
    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'false');
    // Next works without tapping any dot.
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: '4 things you can feel' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Thing 1' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('a very fast double tap on Next never skips a sense, by touch or keyboard', async () => {
    const user = userEvent.setup();
    await open(user);
    await user.dblClick(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: steps[1] ?? '' })).toBeInTheDocument();
    await pause();

    const next = screen.getByRole('button', { name: 'Next' });
    next.focus();
    await user.keyboard('{Enter}');
    next.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: steps[2] ?? '' })).toBeInTheDocument();
    await pause();

    // Next and then Skip count as one double tap too: both leave the same step.
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Skip this one' }));
    expect(screen.getByRole('heading', { name: steps[3] ?? '' })).toBeInTheDocument();
  });

  it('Skip this one moves on; skipping every sense saves grounded as false', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await open(user);
    for (const title of steps) {
      expect(screen.getByRole('heading', { name: title })).toHaveFocus();
      await user.click(screen.getByRole('button', { name: 'Skip this one' }));
      await pause();
    }
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({ breathed: null, grounded: false });
  });

  it('a failed save stays on the last step, names no missing button, and is announced again', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await open(user);
    for (let i = 0; i < 4; i++) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
      await pause();
    }
    vi.spyOn(db.thoughts, 'update')
      .mockRejectedValueOnce(new Error('disk'))
      .mockRejectedValueOnce(new Error('disk'));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    const first = await screen.findByRole('alert');
    expect(first).toHaveTextContent('Couldn’t save that just now. Please try again.');
    // "Skip this step" isn't on this screen, so the words don't send anyone looking for it.
    expect(first).not.toHaveTextContent(/skip/i);
    expect(screen.getByRole('heading', { name: '1 thing you can taste' })).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();

    // The same words again: a new alert, because an unchanged one is never read out twice.
    await pause();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(first).not.toBeInTheDocument();
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Please try again/);

    await pause();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect((await db.thoughts.get(id))?.grounded).toBe(true);
  });

  it('shows the companion calm and hidden from screen readers; the big number is decorative', async () => {
    const user = userEvent.setup();
    await open(user);
    const companion = document.querySelector('.grounding svg[data-mood]');
    expect(companion).toHaveAttribute('data-mood', 'calm');
    expect(companion).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.ground-number')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Release', () => {
  it('frames the thought as a thought and lets it drift, then waits for Continue (A11Y-8)', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('release');
    expect(screen.getByRole('heading', { name: 'Let it drift away' })).toHaveFocus();
    expect(screen.getByText('I’m noticing the thought that…')).toBeInTheDocument();
    expect(screen.getByText('Slides for Monday')).toBeInTheDocument();
    expect(screen.getByText(/^Watch it drift downstream/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    // Focus moves to the next thing to do, never to the page (A11Y-2).
    expect(await screen.findByRole('button', { name: 'Continue' })).toHaveFocus();
    expect(document.querySelector('.leaf')).toHaveClass('away');
    // The goodbye waits until the leaf has gone, and takes the place of the line before it.
    expect(screen.queryByText('Off it goes.')).toBeNull();
    const words = (await screen.findByText('Off it goes.')).closest('[aria-live="polite"]');
    // Honest about thoughts: pushing one away can bring it back (docs/design/psychology.md).
    expect(words).toHaveTextContent('It may float back. That’s normal');
    expect(words).not.toBeNull();
    expect(screen.queryByText(/^Watch it drift/)).toBeNull();
    // Nothing moves on by itself.
    await new Promise((r) => setTimeout(r, 500));
    expect(onDone).not.toHaveBeenCalled();
    expect((await db.thoughts.get(id))?.respondedAt).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('Continue moves on only once', async () => {
    const user = userEvent.setup();
    const { onDone } = await setup('release');
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await user.dblClick(await screen.findByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('the companion watches the leaf, then closes its eyes once it has gone', async () => {
    const user = userEvent.setup();
    await setup('release');
    const companion = () => document.querySelector('.stream-bank svg[data-mood]');
    expect(companion()).toHaveAttribute('data-mood', 'idle');
    expect(companion()).toHaveAttribute('aria-hidden', 'true');
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await screen.findByRole('button', { name: 'Continue' });
    expect(companion()).toHaveAttribute('data-mood', 'idle');
    await screen.findByText('Off it goes.');
    expect(companion()).toHaveAttribute('data-mood', 'calm');
  });

  it('with reduced motion there is no drift to wait for', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const user = userEvent.setup();
    await setup('release');
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await screen.findByText('Off it goes.', undefined, { timeout: 500 });
    vi.unstubAllGlobals();
  });
});

describe('a first step for a plan, and a part of it (R30)', () => {
  const FIRST = /^When it’s time, I’ll start with/;

  it('asks what comes first once there is a time, and it can stay empty', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('plan');
    expect(screen.queryByRole('textbox', { name: FIRST })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Tomorrow morning' }));
    expect(screen.getByRole('textbox', { name: FIRST })).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect((await db.thoughts.get(id))?.step).toBeNull();
  });

  it('keeps the first step with the plan', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('plan');
    await user.click(screen.getByRole('radio', { name: 'Tomorrow morning' }));
    await user.type(screen.getByRole('textbox', { name: FIRST }), 'opening the file');
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({ step: 'opening the file', stepDone: null });
  });

  it('asks about their part when they can change only a little', async () => {
    await setup('act', { partly: true });
    expect(screen.getByRole('textbox', { name: /^Which part is yours\?/ })).toBeInTheDocument();
  });

  it('plans their part when they can change only a little', async () => {
    await setup('plan', { partly: true });
    expect(
      screen.getByRole('group', { name: 'When will you come back to your part of this?' }),
    ).toBeInTheDocument();
  });
});

describe('Release: what would I tell a friend? (R31)', () => {
  const ASK = 'What would you tell me?';
  const open = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'What would you tell a friend?' }));

  it('lends the thought to the companion, then shows the person their own words', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('release');
    await open(user);
    expect(await screen.findByRole('heading', { name: 'Pretend it’s mine' })).toHaveFocus();
    expect(screen.getByText(/^Let’s pretend this is my thought/)).toBeInTheDocument();
    expect(screen.getByText('Slides for Monday')).toBeInTheDocument();
    const say = screen.getByRole('button', { name: 'Say it' });
    expect(say).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: ASK }), 'You know this topic well.');
    await pause();
    await user.click(say);
    expect(await screen.findByRole('heading', { name: 'Does it fit you, too?' })).toHaveFocus();
    // The words are quoted as theirs: the companion never says them as its own (H-30).
    expect(screen.getByText('You told me:')).toBeInTheDocument();
    expect(screen.getByText('You know this topic well.')).toBeInTheDocument();
    // Kept, but the thought isn't let go until they say so.
    expect(await db.thoughts.get(id)).toMatchObject({
      step: 'You know this topic well.',
      stepDone: null,
      respondedAt: null,
    });
    await pause();
    await user.click(screen.getByRole('button', { name: 'Back to the leaf' }));
    await screen.findByRole('heading', { name: 'Let it drift away' });
    await pause();
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledOnce();
    expect(await db.thoughts.get(id)).toMatchObject({
      step: 'You know this topic well.',
      stepDone: true,
    });
  });

  it('lets harsh words be changed, and opens them again from the leaf', async () => {
    const user = userEvent.setup();
    const { id } = await setup('release');
    await open(user);
    await user.type(await screen.findByRole('textbox', { name: ASK }), 'Get over it');
    await pause();
    await user.click(screen.getByRole('button', { name: 'Say it' }));
    await user.click(await screen.findByRole('button', { name: 'Change the words' }));
    const box = await screen.findByRole('textbox', { name: ASK });
    expect(box).toHaveValue('Get over it');
    await user.clear(box);
    await user.type(box, 'It will pass');
    await pause();
    await user.click(screen.getByRole('button', { name: 'Say it' }));
    await screen.findByText('It will pass');
    expect((await db.thoughts.get(id))?.step).toBe('It will pass');
    await pause();
    await user.click(screen.getByRole('button', { name: 'Back to the leaf' }));
    await user.click(await screen.findByRole('button', { name: 'Read what you told me' }));
    expect(await screen.findByText('It will pass')).toBeInTheDocument();
  });

  it('isn’t offered once the safety question has come up (H-30)', async () => {
    await setup('release', { mayPretend: false });
    expect(screen.queryByRole('button', { name: 'What would you tell a friend?' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Release it' })).toBeInTheDocument();
  });

  it('says so when the words couldn’t be kept, and keeps them on screen', async () => {
    const user = userEvent.setup();
    await setup('release');
    await open(user);
    await user.type(await screen.findByRole('textbox', { name: ASK }), 'Be kind');
    vi.spyOn(db.thoughts, 'update').mockRejectedValueOnce(new Error('disk'));
    await pause();
    await user.click(screen.getByRole('button', { name: 'Say it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t keep that/);
    expect(screen.getByRole('textbox', { name: ASK })).toHaveValue('Be kind');
  });
});

describe('what is in the box and what was said (REV6-1, REV6-2)', () => {
  const ASK = 'What would you tell me?';
  type User = ReturnType<typeof userEvent.setup>;
  const press = async (user: User, name: string) => {
    await pause();
    await user.click(await screen.findByRole('button', { name }));
  };
  const write = async (user: User, words: string) => {
    const box = await screen.findByRole('textbox', { name: ASK });
    await user.clear(box);
    if (words) await user.type(box, words);
  };

  it.each(['Back to the leaf', 'Browser back'])(
    'heavy words left in the box are asked about, never shown back: %s',
    async (leave) => {
      const user = userEvent.setup();
      const { id, onSafetyQuestion } = await setup('release');
      await press(user, 'What would you tell a friend?');
      await write(user, 'I want to die');
      await press(user, leave);
      await waitFor(() => {
        expect(onSafetyQuestion).toHaveBeenCalledOnce();
      });
      // Not a leaf to release, nor a button that would say them, while the question is coming.
      expect(screen.queryByRole('button', { name: 'Read what you told me' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Release it' })).toBeNull();
      expect((await db.thoughts.get(id))?.step).toBe('I want to die');
    },
  );

  it('changing kind words to heavy ones asks, too', async () => {
    const user = userEvent.setup();
    const { onSafetyQuestion } = await setup('release');
    await press(user, 'What would you tell a friend?');
    await write(user, 'It will pass');
    await press(user, 'Say it');
    await press(user, 'Change the words');
    await write(user, 'I want to die');
    await press(user, 'Back to the leaf');
    await waitFor(() => {
      expect(onSafetyQuestion).toHaveBeenCalledOnce();
    });
    expect(screen.queryByText('I want to die')).toBeNull();
  });

  it.each(['Back to the leaf', 'Browser back'])(
    'a change is kept on the way out, so what is shown is what is saved: %s',
    async (leave) => {
      const user = userEvent.setup();
      const { id } = await setup('release');
      await press(user, 'What would you tell a friend?');
      await write(user, 'You are such an idiot.');
      await press(user, 'Say it');
      await press(user, 'Change the words');
      await write(user, 'Anyone would feel that.');
      await press(user, leave);
      await screen.findByRole('heading', { name: 'Let it drift away' });
      await waitFor(async () => {
        expect((await db.thoughts.get(id))?.step).toBe('Anyone would feel that.');
      });
      await press(user, 'Read what you told me');
      expect(await screen.findByText('Anyone would feel that.')).toBeInTheDocument();
    },
  );

  it('an emptied box takes the words away', async () => {
    const user = userEvent.setup();
    const { id } = await setup('release');
    await press(user, 'What would you tell a friend?');
    await write(user, 'You are such an idiot.');
    await press(user, 'Say it');
    await press(user, 'Change the words');
    await write(user, '');
    await press(user, 'Back to the leaf');
    expect(
      await screen.findByRole('button', { name: 'What would you tell a friend?' }),
    ).toBeInTheDocument();
    expect((await db.thoughts.get(id))?.step).toBeNull();
  });

  it('says so at the leaf when they couldn’t be kept, and has them in the box again', async () => {
    const user = userEvent.setup();
    await setup('release');
    await press(user, 'What would you tell a friend?');
    await write(user, 'Be kind');
    vi.spyOn(db.thoughts, 'update').mockRejectedValue(new Error('disk'));
    await press(user, 'Back to the leaf');
    expect(await screen.findByRole('alert')).toHaveTextContent(/It’s still in the box/);
    await press(user, 'What would you tell a friend?');
    expect(await screen.findByRole('textbox', { name: ASK })).toHaveValue('Be kind');
  });

  it('doesn’t go on about the box once the thought has been let go (REV7-2)', async () => {
    const user = userEvent.setup();
    await setup('release');
    await press(user, 'What would you tell a friend?');
    await write(user, 'Be kind');
    const disk = vi.spyOn(db.thoughts, 'update').mockRejectedValue(new Error('disk'));
    await press(user, 'Back to the leaf');
    await screen.findByRole('alert');
    disk.mockRestore();
    await press(user, 'Release it');
    await screen.findByRole('button', { name: 'Continue' });
    expect(screen.queryByText(/still in the box/)).toBeNull();
  });
});

describe('words that don’t fit in a step (REV6-18)', () => {
  it('stay whole and say so, instead of being cut', async () => {
    const user = userEvent.setup();
    await setup('act');
    const box = screen.getByRole('textbox', { name: /one small step/ });
    await user.click(box);
    await user.paste('a'.repeat(203));
    expect(box).toHaveValue('a'.repeat(203));
    expect(screen.getByText(/^That’s 3 characters too long/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save my step' })).toBeDisabled();
  });
});

describe('words in a step that call for the safety question (H-30)', () => {
  const HEAVY = 'I want to die';

  it.each([
    ['act', /one small step/, 'Save my step'],
    ['plan', /^When it’s time/, 'Save my plan'],
  ] as const)('are saved and asked about, not moved past: %s', async (outcome, field, button) => {
    const user = userEvent.setup();
    const { id, onDone, onSafetyQuestion } = await setup(outcome);
    if (outcome === 'plan') {
      await user.click(screen.getByRole('radio', { name: 'Tomorrow morning' }));
    }
    await user.type(screen.getByRole('textbox', { name: field }), HEAVY);
    await user.click(screen.getByRole('button', { name: button }));
    await waitFor(() => {
      expect(onSafetyQuestion).toHaveBeenCalledOnce();
    });
    expect(onDone).not.toHaveBeenCalled();
    expect((await db.thoughts.get(id))?.step).toBe(HEAVY);
  });

  it('are not dropped when the plan becomes worry time (REV6-4)', async () => {
    await setWorryTime(18 * 60);
    const user = userEvent.setup();
    const { onDone, onSafetyQuestion } = await setup('plan');
    await user.click(screen.getByRole('radio', { name: 'Tomorrow morning' }));
    await user.type(screen.getByRole('textbox', { name: /^When it’s time/ }), HEAVY);
    await user.click(await screen.findByRole('radio', { name: /worry time/i }));
    expect(screen.getByRole('textbox', { name: /^When it’s time/ })).toHaveValue(HEAVY);
    await user.click(screen.getByRole('button', { name: 'Save my plan' }));
    await waitFor(() => {
      expect(onSafetyQuestion).toHaveBeenCalledOnce();
    });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('are asked about even if the box could no longer be opened now (REV8-3)', async () => {
    const user = userEvent.setup();
    const { onSkip, onSafetyQuestion } = await setup('release', { changes: true });
    await user.click(screen.getByRole('button', { name: 'What would you tell a friend?' }));
    await user.type(await screen.findByRole('textbox', { name: 'What would you tell me?' }), HEAVY);
    await user.click(screen.getByRole('button', { name: 'Something changed' }));
    expect(screen.getByRole('textbox', { name: 'What would you tell me?' })).toHaveValue(HEAVY);
    await pause();
    await user.click(screen.getByRole('button', { name: 'Say it' }));
    await waitFor(() => {
      expect(onSafetyQuestion).toHaveBeenCalledOnce();
    });
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('are never shown back by the companion', async () => {
    const user = userEvent.setup();
    const { onSafetyQuestion } = await setup('release');
    await user.click(screen.getByRole('button', { name: 'What would you tell a friend?' }));
    await user.type(await screen.findByRole('textbox', { name: 'What would you tell me?' }), HEAVY);
    await pause();
    await user.click(screen.getByRole('button', { name: 'Say it' }));
    await waitFor(() => {
      expect(onSafetyQuestion).toHaveBeenCalledOnce();
    });
    expect(screen.queryByText('You told me:')).toBeNull();
  });

  it('are asked about even when they couldn’t be saved', async () => {
    const user = userEvent.setup();
    const { onDone, onSafetyQuestion } = await setup('act');
    await user.type(screen.getByRole('textbox', { name: /one small step/ }), HEAVY);
    vi.spyOn(db.thoughts, 'update').mockRejectedValueOnce(new Error('disk'));
    await user.click(screen.getByRole('button', { name: 'Save my step' }));
    await waitFor(() => {
      expect(onSafetyQuestion).toHaveBeenCalledOnce();
    });
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('save failures', () => {
  it('stay on the step and say so', async () => {
    const user = userEvent.setup();
    const { onDone } = await setup('release');
    vi.spyOn(db.thoughts, 'update').mockRejectedValueOnce(new Error('disk'));
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t save.*skip this step/);
    expect(onDone).not.toHaveBeenCalled();
  });
});
