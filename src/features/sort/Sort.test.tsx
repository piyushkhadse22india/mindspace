import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { saveDump } from '../../data/dumps';
import { saveThoughts } from '../../data/thoughts';
import { SortScreen, SUGGESTION_MOOD } from './SortScreen';

async function renderSort(texts = ['Slides for Monday', 'Rent is due']) {
  const dumpId = await saveDump(texts.join(' '), 'typed');
  await saveThoughts(dumpId, texts);
  render(<SortScreen dumpId={dumpId} onSorted={vi.fn()} />);
  await screen.findByRole('heading', { name: /Thought 1 of/ });
}

describe('Sort (Direction D)', () => {
  it('shows progress as a labelled progress bar', async () => {
    await renderSort();
    const bar = screen.getByRole('progressbar', { name: 'Thought 1 of 2' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '2');
  });

  it.each([
    ['Yes', 'Now', 'Act', 'happy'],
    ['Yes', 'Later', 'Plan', 'curious'],
    ['No', 'Strong', 'Soothe', 'calm'],
    ['No', 'Manageable', 'Release', 'calm'],
  ])('%s + %s suggests %s on its colour, with the companion %s', async (q1, q2, label, mood) => {
    const user = userEvent.setup();
    await renderSort();
    await user.click(screen.getByRole('radio', { name: q1 }));
    await user.click(screen.getByRole('radio', { name: q2 }));
    const card = screen.getByRole('heading', { name: `Try: ${label}` }).closest('section');
    expect(card).toHaveClass('filled', `outcome-${label.toLowerCase()}`);
    expect(card?.querySelector('svg.companion')).toHaveAttribute('data-mood', mood);
  });

  it('maps every way out to a companion mood that is never playful for Soothe or Release', () => {
    expect(SUGGESTION_MOOD).toEqual({
      act: 'happy',
      plan: 'curious',
      soothe: 'calm',
      release: 'calm',
    });
  });

  it('offers the four ways out as outcome-coloured tiles', async () => {
    const user = userEvent.setup();
    await renderSort();
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Now' }));
    await user.click(screen.getByRole('button', { name: 'Choose another way' }));
    for (const o of ['act', 'plan', 'soothe', 'release']) {
      expect(document.querySelector(`.btn.outcome.outcome-${o}`)).toBeInTheDocument();
    }
  });
});
