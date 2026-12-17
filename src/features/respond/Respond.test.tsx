import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { getThoughts, saveThoughts } from '../../data/thoughts';
import { CALENDAR_TITLE } from '../../domain/plan';
import type { Outcome } from '../../domain/routing';
import { RespondStep } from './RespondStep';

async function setup(outcome: Outcome) {
  const dumpId = await saveDump('Slides for Monday', 'typed');
  await saveThoughts(dumpId, ['Slides for Monday']);
  const [t] = await getThoughts(dumpId);
  if (t?.id === undefined) throw new Error('no thought');
  const onDone = vi.fn();
  const onSkip = vi.fn();
  render(
    <RespondStep
      outcome={outcome}
      thoughtId={t.id}
      thought={t.text}
      onDone={onDone}
      onSkip={onSkip}
    />,
  );
  return { id: t.id, onDone, onSkip };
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
    const save = screen.getByRole('button', { name: 'Act on it' });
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
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(['Act on it', 'Skip this step']);
  });

  it('a double tap saves once and moves on once (QA-2)', async () => {
    const user = userEvent.setup();
    const { onDone } = await setup('act');
    await user.type(screen.getByRole('textbox', { name: /one small step/ }), 'Open the file');
    await user.dblClick(screen.getByRole('button', { name: 'Act on it' }));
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
    await user.click(screen.getByRole('button', { name: 'Plan it' }));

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
    expect(screen.getByRole('button', { name: 'Plan it' })).toBeDisabled();
    await user.clear(input);
    await user.type(input, '2099-05-04T18:30');
    expect(input).toHaveAttribute('aria-invalid', 'false');
    await user.click(screen.getByRole('button', { name: 'Plan it' }));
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
    await user.click(screen.getByRole('button', { name: 'Plan it' }));
    expect(await screen.findByText(/^Tomorrow at/)).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    expect((await db.thoughts.get(id))?.plannedFor).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Plan it' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(new Date((await db.thoughts.get(id))?.plannedFor ?? 0).getDate()).toBe(17);
  });
});

describe('Soothe', () => {
  it('names a feeling, breathes for a minute and saves both', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    // Fake only the clock and interval the breathing timer uses; the database needs real timers.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    await user.click(screen.getByRole('radio', { name: 'Overwhelmed' }));
    await user.click(screen.getByRole('button', { name: 'Breathe for a minute' }));

    expect(screen.getByRole('heading', { name: 'Breathe along' })).toHaveFocus();
    expect(screen.getByText('Breathe in')).toBeInTheDocument();
    // The companion is the guide: it grows on the in-breath and settles on the out-breath.
    const guide = () => document.querySelector('.breath-companion');
    expect(guide()).toHaveClass('in');
    expect(guide()?.querySelector('svg')).toHaveAttribute('data-mood', 'calm');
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

  it('offers breathing and grounding as two equal choices, the feeling optional', async () => {
    await setup('soothe');
    expect(screen.getByRole('heading', { name: 'Name it, then settle' })).toHaveFocus();
    const group = screen.getByRole('group', { name: /Then choose one/ });
    const breathe = screen.getByRole('button', { name: 'Breathe for a minute' });
    const ground = screen.getByRole('button', { name: 'Ground yourself' });
    expect(group).toContainElement(breathe);
    expect(group).toContainElement(ground);
    // Same look, neither the default; each says what it is.
    expect(breathe.className).toBe(ground.className);
    expect(breathe).toHaveAccessibleDescription('Slow breaths: in for 4, out for 6.');
    expect(ground).toHaveAccessibleDescription('Notice what’s around you, 5 to 1.');
    expect(screen.getByRole('button', { name: 'Skip this step' })).toBeInTheDocument();
  });

  it('can skip the feeling word and stop breathing early', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Breathe for a minute' }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({
      feeling: null,
      breathed: false,
      grounded: null,
    });
  });

  it('a double tap on Stop saves once and moves on once (QA-2)', async () => {
    const user = userEvent.setup();
    const { onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Breathe for a minute' }));
    await user.dblClick(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(onDone).toHaveBeenCalledOnce();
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

  it('walks all five senses, one per screen, and saves grounded with the feeling', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('radio', { name: 'Anxious' }));
    await user.click(screen.getByRole('button', { name: 'Ground yourself' }));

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
    await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Ground yourself' }));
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

  it('Skip this one moves on; skipping every sense saves grounded as false', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Ground yourself' }));
    for (const title of steps) {
      expect(screen.getByRole('heading', { name: title })).toHaveFocus();
      await user.click(screen.getByRole('button', { name: 'Skip this one' }));
    }
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({ breathed: null, grounded: false });
  });

  it('Stop ends early on any step and saves grounded as false', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Ground yourself' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Skip this one' }));
    expect(screen.getByRole('heading', { name: '3 things you can hear' })).toHaveFocus();
    await user.dblClick(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(onDone).toHaveBeenCalledOnce();
    expect(await db.thoughts.get(id)).toMatchObject({
      feeling: null,
      breathed: null,
      grounded: false,
    });
  });

  it('a failed save keeps the last step on screen so Done can be tried again', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Ground yourself' }));
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Next' }));
    vi.spyOn(db.thoughts, 'update').mockRejectedValueOnce(new Error('disk'));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t save/);
    expect(screen.getByRole('heading', { name: '1 thing you can taste' })).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect((await db.thoughts.get(id))?.grounded).toBe(true);
  });

  it('shows the companion calm and hidden from screen readers; the big number is decorative', async () => {
    const user = userEvent.setup();
    await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Ground yourself' }));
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
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    expect(await screen.findByText('Off it goes.')).toBeInTheDocument();
    expect(document.querySelector('.leaf')).toHaveClass('away');
    // Focus moves to the next thing to do, never to the page (A11Y-2).
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus();
    // Nothing moves on by itself.
    await new Promise((r) => setTimeout(r, 2_500));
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

  it('shows the companion calmly on the bank, hidden from screen readers', async () => {
    await setup('release');
    const companion = document.querySelector('.stream-bank svg');
    expect(companion).toHaveAttribute('data-mood', 'calm');
    expect(companion).toHaveAttribute('aria-hidden', 'true');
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
