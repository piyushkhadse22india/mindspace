import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from '../../data/appLock';
import { db, type Thought } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { getThoughts, saveThoughts } from '../../data/thoughts';
import { LookBackScreen } from './LookBackScreen';

const NOW = new Date(2026, 11, 16, 12, 0);
const on = (day: number) => new Date(2026, 11, day, 10).getTime();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  resetLockState('disabled');
});
afterEach(() => {
  vi.useRealTimers();
});

/** An entry of a given day, whose thoughts already have what `more` says. */
async function entry(
  day: number,
  thoughts: readonly (Partial<Thought> & { text: string })[],
  lighter: boolean | null = null,
) {
  const texts = thoughts.map((t) => t.text);
  const id = await saveDump(texts.join('\n'), 'typed');
  await db.dumps.update(id, { createdAt: on(day), lighter });
  await saveThoughts(id, texts);
  const rows = await getThoughts(id);
  for (const [i, row] of rows.entries()) {
    await db.thoughts.update(row.id ?? -1, { respondedAt: on(day), ...thoughts[i] });
  }
  return id;
}

const part = async (name: string) => within(await screen.findByRole('region', { name }));

describe('the look-back screen (PRD R25)', () => {
  it('says what the week held in words, with no number and nothing left undone', async () => {
    await entry(
      14,
      [
        { text: 'Priya', outcome: 'act', step: 'Sent her a message', stepDone: true },
        { text: 'Slides', outcome: 'act', step: 'Not started', stepDone: false },
        { text: 'The dinner', outcome: 'release', stepDone: true },
        { text: 'Racing', outcome: 'soothe', breathed: true },
      ],
      true,
    );
    await entry(15, [{ text: 'A bad day', outcome: 'release', respondedAt: on(15) }], false);
    render(<LookBackScreen onBack={vi.fn()} />);

    expect(await screen.findByText(/^You felt lighter after sorting on \w+\.$/)).toBeVisible();
    const finished = await part('What you finished');
    expect(finished.getAllByRole('listitem')).toHaveLength(1);
    expect(finished.getByText('Sent her a message')).toBeInTheDocument();
    const cared = await part('How you looked after yourself');
    expect(cared.getByText('You took a minute to breathe.')).toBeInTheDocument();
    expect(cared.getByText('You let something go.')).toBeInTheDocument();
    expect(cared.queryByText(/around you/)).toBeNull();

    const words = document.body.textContent;
    expect(words).not.toMatch(/\d/);
    expect(words).not.toMatch(/The dinner|Not started|Racing|bad day|not lighter/i);
  });

  it('keeps old worries closed until asked for', async () => {
    const user = userEvent.setup();
    await entry(1, [{ text: 'Priya is upset with me', outcome: 'plan' }]);
    await entry(5, [{ text: 'Priya is upset with me', outcome: 'plan' }]);
    await entry(15, [{ text: 'Buy a kettle', outcome: 'plan' }]);
    render(<LookBackScreen onBack={vi.fn()} />);

    const quiet = await part('What’s been quiet');
    expect(quiet.getByText(/hasn’t come up this week/)).toBeInTheDocument();
    expect(screen.queryByText('Priya is upset with me')).toBeNull();
    const toggle = quiet.getByRole('button', { name: 'Show what it was', expanded: false });
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(quiet.getByText('Priya is upset with me')).toBeInTheDocument();
    await user.click(toggle);
    expect(screen.queryByText('Priya is upset with me')).toBeNull();
  });

  it('is kind about an empty week, and calls nothing missing', async () => {
    render(<LookBackScreen onBack={vi.fn()} />);
    expect(
      await screen.findByText('Not much to look back on this week, and that’s fine.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('starts at its title, stays calm, and goes back to History', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    await entry(14, [{ text: 'x y', outcome: 'act', step: 'Done it', stepDone: true }], true);
    render(<LookBackScreen onBack={onBack} />);
    expect(screen.getByRole('heading', { name: 'Your last seven days' })).toHaveFocus();
    await part('What you finished');
    expect(document.querySelector('.companion')).toHaveAttribute('data-mood', 'idle');
    await user.click(screen.getByRole('button', { name: 'Back to History' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
