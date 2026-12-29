import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import * as openSteps from '../../data/openSteps';
import { saveResponse } from '../../data/responses';
import { chooseOutcome, getThoughts, saveThoughts } from '../../data/thoughts';
import { ClosedScreen } from './ClosedScreen';

afterEach(() => {
  vi.restoreAllMocks();
});

async function closeWith(steps: string[], more: Partial<ComponentProps<typeof ClosedScreen>> = {}) {
  const dumpId = await saveDump('Things to do', 'typed');
  await saveThoughts(
    dumpId,
    steps.map((s) => `About ${s}`),
  );
  const ids = (await getThoughts(dumpId)).map((t) => t.id ?? 0);
  for (const [i, step] of steps.entries()) {
    await chooseOutcome(ids[i] ?? 0, 'act', true);
    await saveResponse(ids[i] ?? 0, { kind: 'act', step, stepDone: false });
  }
  render(
    <ClosedScreen
      summary={{ act: steps.length, plan: 0, soothe: 0, release: 0 }}
      sortedDumpId={dumpId}
      onAgain={vi.fn()}
      offersSteps
      {...more}
    />,
  );
  return ids;
}

describe('small steps on Saved (R30)', () => {
  it('can be ticked, and the companion hops', async () => {
    const user = userEvent.setup();
    const [id = 0] = await closeWith(['Open the form']);
    expect(
      await screen.findByRole('heading', { name: 'If you feel like it now:' }),
    ).toBeInTheDocument();
    const box = screen.getByRole('checkbox', { name: 'Open the form' });
    expect(box).not.toBeChecked();
    expect(document.querySelector('.on-page')).not.toHaveAttribute('data-glad');
    await user.click(box);
    expect(box).toBeChecked();
    expect(document.querySelector('.on-page')).toHaveAttribute('data-glad');
    await waitFor(async () => {
      expect((await db.thoughts.get(id))?.stepDone).toBe(true);
    });
    await user.click(box);
    await waitFor(async () => {
      expect((await db.thoughts.get(id))?.stepDone).toBe(false);
    });
  });

  it('go away with “Done for now”, with no word about the ones left', async () => {
    const user = userEvent.setup();
    await closeWith(['Open the form', 'Text the landlord']);
    await screen.findByRole('heading', { name: 'If you feel like it now:' });
    await user.click(screen.getByRole('button', { name: 'Done for now' }));
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(document.body).not.toHaveTextContent(/left|still|unfinished|forgot/i);
  });

  it('takes the tick back and says so when it couldn’t be saved', async () => {
    const user = userEvent.setup();
    vi.spyOn(openSteps, 'markStepDone').mockRejectedValue(new Error('disk'));
    await closeWith(['Open the form']);
    const box = await screen.findByRole('checkbox', { name: 'Open the form' });
    await user.click(box);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t save that tick/);
    expect(box).not.toBeChecked();
  });

  it('shows what is really saved, however fast it was ticked, and forgets the error (REV6-17)', async () => {
    const user = userEvent.setup();
    const mark = vi.spyOn(openSteps, 'markStepDone').mockRejectedValue(new Error('gone'));
    await closeWith(['Open the form']);
    const box = await screen.findByRole('checkbox', { name: 'Open the form' });
    await user.dblClick(box);
    await screen.findByRole('alert');
    await waitFor(() => {
      expect(mark).toHaveBeenCalledTimes(2);
      expect(box).not.toBeChecked();
    });
    mark.mockResolvedValue(undefined);
    await user.click(box);
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    expect(box).toBeChecked();
  });

  it.each([
    ['at night', { offersSteps: false }],
    ['once the safety question has come up', { quiet: true }],
  ])('aren’t offered %s', async (_when, more) => {
    await closeWith(['Open the form'], more);
    await screen.findByRole('group', { name: 'Lighter than before?' });
    await new Promise((r) => setTimeout(r, 60));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('come after the question, so they never push it away', async () => {
    await closeWith(['Open the form']);
    const box = await screen.findByRole('checkbox', { name: 'Open the form' });
    const question = await screen.findByRole('group', { name: 'Lighter than before?' });
    expect(question.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('once the safety question has come up, the close is calm and counts nothing (REV6-5)', async () => {
    await closeWith(['Open the form'], { quiet: true });
    expect(document.querySelector('.closed-pebble svg[data-mood]')).toHaveAttribute(
      'data-mood',
      'calm',
    );
    expect(screen.queryByRole('list', { name: 'What you did' })).toBeNull();
    expect(screen.getByText('You don’t need to hold this right now.')).toBeInTheDocument();
  });

  it('shows the folded page as a picture only', () => {
    render(<ClosedScreen summary={null} onAgain={vi.fn()} />);
    expect(document.querySelector('.closed-page')).toHaveAttribute('aria-hidden', 'true');
  });
});
