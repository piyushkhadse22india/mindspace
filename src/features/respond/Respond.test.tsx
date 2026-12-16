import { act, render, screen, waitFor } from '@testing-library/react';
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
  render(<RespondStep outcome={outcome} thoughtId={t.id} thought={t.text} onDone={onDone} />);
  return { id: t.id, onDone };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Act', () => {
  it('saves one small step', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('act');
    expect(screen.getByRole('heading', { name: 'One small step' })).toHaveFocus();
    const save = screen.getByRole('button', { name: 'Save step' });
    expect(save).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: /one small step/ }), 'Open the file');
    await user.click(screen.getByRole('checkbox', { name: 'I’ve already done it' }));
    await user.click(save);
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({ step: 'Open the file', stepDone: true });
  });

  it('Not now saves nothing', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('act');
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect((await db.thoughts.get(id))?.respondedAt).toBeNull();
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
    await user.click(screen.getByRole('button', { name: 'Save plan' }));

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
    expect(screen.getByText('Choose a time that hasn’t passed yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save plan' })).toBeDisabled();
    await user.clear(input);
    await user.type(input, '2099-05-04T18:30');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect((await db.thoughts.get(id))?.plannedFor).toBe(new Date(2099, 4, 4, 18, 30).getTime());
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
    expect(await db.thoughts.get(id)).toMatchObject({ feeling: 'overwhelmed', breathed: true });
  });

  it('can skip the feeling word and stop breathing early', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('soothe');
    await user.click(screen.getByRole('button', { name: 'Skip to breathing' }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(await db.thoughts.get(id)).toMatchObject({ feeling: null, breathed: false });
  });
});

describe('Release', () => {
  it('frames the thought as a thought and lets it rest', async () => {
    const user = userEvent.setup();
    const { id, onDone } = await setup('release');
    expect(screen.getByText('I’m noticing the thought that…')).toBeInTheDocument();
    expect(screen.getByText('Slides for Monday')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Let it rest' }));
    // The leaf drifts away, then the flow moves on by itself.
    expect(await screen.findByText('Off it goes.')).toBeInTheDocument();
    expect(document.querySelector('.leaf')).toHaveClass('away');
    await waitFor(
      () => {
        expect(onDone).toHaveBeenCalledOnce();
      },
      { timeout: 4_000 },
    );
    expect((await db.thoughts.get(id))?.respondedAt).not.toBeNull();
  });

  it('Continue moves on at once, and only once', async () => {
    const user = userEvent.setup();
    const { onDone } = await setup('release');
    await user.click(screen.getByRole('button', { name: 'Let it rest' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledOnce();
    await new Promise((r) => setTimeout(r, 2_400));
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
    await user.click(screen.getByRole('button', { name: 'Let it rest' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t save/);
    expect(onDone).not.toHaveBeenCalled();
  });
});
