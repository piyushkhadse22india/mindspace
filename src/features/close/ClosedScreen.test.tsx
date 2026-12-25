import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as cameBack from '../../data/cameBack';
import { recordLighter, saveDump } from '../../data/dumps';
import { setCompanionTouch } from '../../data/settings';
import { describeCameBack, type CameBack } from '../../domain/cameBack';
import { resetCompanionTouchForTests } from '../../components/useCompanionTouch';
import { ClosedScreen } from './ClosedScreen';

const summary = { act: 2, plan: 1, soothe: 0, release: 1 };
const found: CameBack = { outcome: 'plan' };

afterEach(() => {
  vi.restoreAllMocks();
  resetCompanionTouchForTests();
});

describe('Saved', () => {
  it('says what was chosen in words, with no total', () => {
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Saved.' })).toHaveFocus();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '2 small steps',
      '1 planned',
      '1 let go',
    ]);
    expect(document.body).not.toHaveTextContent(/sorted|4|total/i);
    expect(screen.getByText('Rest a finger on me to breathe together.')).toBeInTheDocument();
  });

  it('doesn’t invite a touch when touching the companion is switched off', async () => {
    await setCompanionTouch(false);
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} />);
    await waitFor(() => {
      expect(screen.queryByText('Rest a finger on me to breathe together.')).toBeNull();
    });
    expect(screen.queryByRole('button', { name: /^Say hello/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Saved.' })).toBeInTheDocument();
  });

  it('uses the singular for one small step, and shows no chips without a sort', () => {
    const { rerender } = render(
      <ClosedScreen summary={{ act: 1, plan: 0, soothe: 1, release: 0 }} onAgain={vi.fn()} />,
    );
    expect(screen.getByText('1 small step')).toBeInTheDocument();
    expect(screen.getByText('1 soothed')).toBeInTheDocument();
    rerender(<ClosedScreen summary={null} onAgain={vi.fn()} />);
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('“Done for now” says goodbye, moves focus to it and leaves one way back', async () => {
    const user = userEvent.setup();
    const onAgain = vi.fn();
    render(<ClosedScreen summary={summary} onAgain={onAgain} />);
    await user.click(screen.getByRole('button', { name: 'Done for now' }));
    expect(screen.getByRole('heading', { name: 'See you later.' })).toHaveFocus();
    expect(screen.queryByText('Saved.')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done for now' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Put something else down' }));
    expect(onAgain).toHaveBeenCalledOnce();
  });

  it('at night waits for the morning, and can still be sorted now', async () => {
    const user = userEvent.setup();
    const onSortNow = vi.fn();
    render(<ClosedScreen summary={null} onAgain={vi.fn()} onSortNow={onSortNow} />);
    expect(screen.getByText('It’ll be here in the morning.')).toBeInTheDocument();
    expect(screen.getByText('Rest a finger on me to breathe together.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sort it now instead' }));
    expect(onSortNow).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Done for now' }));
    expect(screen.queryByRole('button', { name: 'Sort it now instead' })).toBeNull();
  });
});

describe('Saved: “This came back” and “Lighter than before?”', () => {
  it('arrive together, the line in a status that was already mounted', async () => {
    let answer: (found: CameBack | null) => void = () => undefined;
    vi.spyOn(cameBack, 'getCameBack').mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const id = await saveDump('The rent is due', 'typed');
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={id} />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    expect(screen.queryByText('Lighter than before?')).toBeNull();
    answer(found);
    expect(await screen.findByText('Lighter than before?')).toBeInTheDocument();
    expect(status).toHaveTextContent(describeCameBack(found));
  });

  it('a slow answer is dropped, so it never moves the buttons', async () => {
    let answer: (found: CameBack | null) => void = () => undefined;
    vi.spyOn(cameBack, 'getCameBack').mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const id = await saveDump('The rent is due', 'typed');
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={id} />);
    expect(await screen.findByText('Lighter than before?')).toBeInTheDocument();
    answer(found);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('never asks twice', async () => {
    vi.spyOn(cameBack, 'getCameBack').mockResolvedValue(found);
    const id = await saveDump('The rent is due', 'typed');
    await recordLighter(id, true);
    render(<ClosedScreen summary={summary} onAgain={vi.fn()} sortedDumpId={id} />);
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(describeCameBack(found));
    });
    expect(screen.queryByText('Lighter than before?')).toBeNull();
  });
});

describe('The close after a crisis', () => {
  it('stays plain: no pebble, no chips, no goodbye, one quiet way back', async () => {
    const user = userEvent.setup();
    const onAgain = vi.fn();
    const { container } = render(<ClosedScreen summary={null} onAgain={onAgain} afterCrisis />);
    expect(screen.getByRole('heading', { name: 'Your words are saved.' })).toHaveFocus();
    expect(screen.getByText('Look after yourself first.')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Back to the start' }));
    expect(onAgain).toHaveBeenCalledOnce();
  });
});
