import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { SortAt } from '../../app/flow';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { deleteThought } from '../../data/history';
import { saveResponse } from '../../data/responses';
import { chooseOutcome, getThoughts, saveThoughts } from '../../data/thoughts';
import { OUTCOMES } from '../../domain/routing';
import { SortScreen, SUGGESTION_MOOD } from './SortScreen';

/** Holds `at` the way the app's flow does, so cards and steps move as they do in the app. */
function Harness({ dumpId, onSorted }: { dumpId: number; onSorted: () => void }) {
  const [at, setAt] = useState<SortAt | null>(null);
  return (
    <SortScreen
      dumpId={dumpId}
      at={at}
      onPlace={setAt}
      onMove={setAt}
      onBack={() => {
        setAt((a) =>
          a?.view === 'step'
            ? { index: a.index, view: 'card' }
            : a && { index: a.index - 1, view: 'card' },
        );
      }}
      onSorted={onSorted}
      onLeave={vi.fn()}
      onGone={vi.fn()}
      onSafetyQuestion={vi.fn()}
      mayPretend
    />
  );
}

async function seed(texts = ['Slides for Monday', 'Rent is due']) {
  const dumpId = await saveDump(texts.join(' '), 'typed');
  await saveThoughts(dumpId, texts);
  return dumpId;
}

async function renderSort(texts?: string[]) {
  const dumpId = await seed(texts);
  const onSorted = vi.fn();
  render(<Harness dumpId={dumpId} onSorted={onSorted} />);
  await screen.findByRole('heading', { name: /Thought \d of/ });
  return { dumpId, onSorted };
}

describe('Sort (Direction D)', () => {
  it('says where the person is once, and the bar has nothing done yet', async () => {
    await renderSort();
    expect(screen.getAllByText(/Thought 1 of 2/)).toHaveLength(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(document.querySelector('.progress-fill')).toHaveStyle({ width: '6%' });
  });

  it.each([
    ['Yes', 'Now', 'act', 'Do one small step now', 'happy'],
    ['Yes', 'Later', 'plan', 'Park it for later', 'curious'],
    ['No', 'Strong', 'soothe', 'Calm your body first', 'calm'],
    ['No', 'Manageable', 'release', 'Step back and let it rest', 'calm'],
  ] as const)(
    '%s + %s suggests %s: what it gives you as the headline, its colour, its companion',
    async (q1, q2, outcome, headline, mood) => {
      const user = userEvent.setup();
      await renderSort();
      await user.click(screen.getByRole('radio', { name: q1 }));
      await user.click(screen.getByRole('radio', { name: q2 }));
      const { label } = OUTCOMES[outcome];
      const card = screen.getByRole('region', { name: `${label} ${headline}` });
      expect(within(card).getByRole('heading', { name: headline })).toBeInTheDocument();
      expect(card).toHaveClass('filled', `outcome-${outcome}`);
      // On its own dark ground, so it never fades into the card.
      const companion = card.querySelector('.suggestion-companion svg.companion');
      expect(companion).toHaveAttribute('data-mood', mood);
    },
  );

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

describe('Sort: answered questions fold away', () => {
  const answerBoth = async (
    user: ReturnType<typeof userEvent.setup>,
    first: string,
    then: string,
  ) => {
    await user.click(screen.getByRole('radio', { name: first }));
    await user.click(screen.getByRole('radio', { name: then }));
  };

  it('into one row with the answers and "Change", with focus on it', async () => {
    const user = userEvent.setup();
    await renderSort();
    await user.click(screen.getByRole('radio', { name: 'A little' }));
    expect(screen.queryByRole('button', { name: 'Change your answers' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText('A little · Later')).toBeInTheDocument();
    // The answered radio is gone, so focus goes to what took its place (A11Y-2).
    const change = screen.getByRole('button', { name: 'Change your answers' });
    expect(change).toHaveFocus();
    expect(change).toHaveTextContent(/^Change$/);
  });

  it('"Change" reopens them with the answers still in, on the first one', async () => {
    const user = userEvent.setup();
    await renderSort();
    await answerBoth(user, 'Yes', 'Now');
    await user.click(screen.getByRole('button', { name: 'Change your answers' }));
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Yes' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Now' })).toBeChecked();

    // A new first answer waits for the second, so arrowing through never folds them early.
    await user.click(screen.getByRole('radio', { name: 'A little' }));
    expect(screen.getByRole('radio', { name: 'Now' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    expect(screen.getByText('A little · Later')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Park it for later' })).toBeInTheDocument();
  });

  it('an answer that asks another second question waits for it', async () => {
    const user = userEvent.setup();
    await renderSort();
    await answerBoth(user, 'Yes', 'Now');
    await user.click(screen.getByRole('button', { name: 'Change your answers' }));
    await user.click(screen.getByRole('radio', { name: 'No' }));
    expect(screen.queryByRole('heading', { name: 'Do one small step now' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Manageable' }));
    expect(screen.getByText('No · Manageable')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Step back and let it rest' })).toBeInTheDocument();
  });
});

describe('Sort: suggestion and choices', () => {
  it('announces the suggestion through a status that exists before it (A11Y-5)', async () => {
    const user = userEvent.setup();
    await renderSort();
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Suggestion: Plan. Park it for later.');
    // The card itself is no longer a live region full of buttons.
    expect(
      screen.getByRole('heading', { name: 'Park it for later' }).closest('section'),
    ).not.toHaveAttribute('aria-live');
  });

  it('puts the suggested action first, before "Choose another way" (UX-5)', async () => {
    const user = userEvent.setup();
    await renderSort();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Strong' }));
    const buttons = [...document.querySelectorAll('.action-dock button')];
    expect(buttons.map((b) => b.textContent)).toEqual([
      'Soothe first',
      'Choose another way',
      'Finish later',
    ]);
    expect(buttons[0]).toHaveClass('primary');
    expect(buttons[1]).toHaveClass('link');
  });

  it('moves focus to the list and back, and a new answer shows the new suggestion (A11Y-2, QA-8)', async () => {
    const user = userEvent.setup();
    await renderSort();
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Now' }));
    await user.click(screen.getByRole('button', { name: 'Choose another way' }));
    expect(screen.getByRole('heading', { name: 'Which way out fits?' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Back to the suggestion' }));
    expect(screen.getByRole('heading', { name: 'Do one small step now' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Choose another way' }));
    await user.click(screen.getByRole('button', { name: 'Change your answers' }));
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    expect(screen.queryByRole('heading', { name: 'Which way out fits?' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Park it for later' })).toBeInTheDocument();
  });

  it('a double tap on the suggested action chooses once and opens one step (QA-2)', async () => {
    const user = userEvent.setup();
    const { dumpId } = await renderSort();
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Now' }));
    await user.dblClick(screen.getByRole('button', { name: 'Act on it' }));
    expect(await screen.findByRole('heading', { name: 'One small step' })).toBeInTheDocument();
    const [first, second] = await getThoughts(dumpId);
    expect(first?.outcome).toBe('act');
    expect(second?.outcome).toBeNull();
  });

  it('Back shows the way out already chosen, with Continue and another way (QA-8)', async () => {
    const user = userEvent.setup();
    await renderSort();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Strong' }));
    await user.click(screen.getByRole('button', { name: 'Choose another way' }));
    await user.click(screen.getByRole('button', { name: /^Act/ }));
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await screen.findByRole('heading', { name: 'Thought 2 of 2' });

    await user.click(screen.getByRole('button', { name: 'Back to the previous thought' }));
    expect(await screen.findByRole('heading', { name: 'You chose: Act' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Calm your body first' })).toBeNull();
    expect(screen.getByText('Done for now.')).toBeInTheDocument();

    // Continue goes past a finished thought to the next open one.
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to the previous thought' }));
    await user.click(await screen.findByRole('button', { name: 'Choose another way' }));
    expect(screen.getByRole('heading', { name: 'Which way out fits?' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Back to the suggestion' }));
    expect(screen.getByRole('heading', { name: 'Calm your body first' })).toHaveFocus();
  });
});

describe('Sort: steps are part of the thought (QA-1)', () => {
  it('resumes on the open step, not the next card', async () => {
    const dumpId = await seed();
    const [first] = await getThoughts(dumpId);
    if (first?.id === undefined) throw new Error('no thought');
    await chooseOutcome(first.id, 'plan', true);
    render(<Harness dumpId={dumpId} onSorted={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: 'Park it with a time' })).toBeInTheDocument();
  });

  it('keeps the entry unsorted until the last step is done, then closes once', async () => {
    const user = userEvent.setup();
    const { dumpId, onSorted } = await renderSort(['Only one worry']);
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'Manageable' }));
    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await screen.findByRole('heading', { name: 'Let it drift away' });
    expect((await db.dumps.get(dumpId))?.status).toBe('unsorted');

    await user.click(screen.getByRole('button', { name: 'Release it' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(onSorted).toHaveBeenCalledOnce();
    });
    expect((await db.dumps.get(dumpId))?.status).toBe('sorted');
  });

  it('arrow keys move through the answers without folding them away (WCAG 3.2.2)', async () => {
    const user = userEvent.setup();
    await renderSort(['Only one worry']);
    screen.getByRole('radio', { name: 'Yes' }).focus();
    await user.keyboard('[Space]');
    await user.tab();
    await user.keyboard('{ArrowDown}');
    const now = screen.getByRole('radio', { name: 'Now' });
    const later = screen.getByRole('radio', { name: 'Later' });
    expect([now, later]).toContain(document.activeElement);
    expect(await screen.findByRole('button', { name: /^(Act on it|Plan it)$/ })).toBeVisible();
    await user.keyboard('{ArrowDown}');
    expect([now, later]).toContain(document.activeElement);
    expect(screen.queryByRole('button', { name: 'Change your answers' })).toBeNull();

    await user.click(now);
    await user.click(later);
    expect(screen.getByRole('button', { name: 'Change your answers' })).toHaveFocus();
  });

  it('marks a skipped step as done, so it is not asked again', async () => {
    const user = userEvent.setup();
    const { dumpId, onSorted } = await renderSort(['Only one worry']);
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    await user.click(screen.getByRole('button', { name: 'Plan it' }));
    await user.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await waitFor(() => {
      // Nothing was planned, so the close must not say so (A11Y3-1).
      expect(onSorted).toHaveBeenCalledWith({ act: 0, plan: 0, soothe: 0, release: 0 });
    });
    const [t] = await getThoughts(dumpId);
    expect(t).toMatchObject({ outcome: 'plan', plannedFor: null });
    expect(t?.respondedAt).not.toBeNull();
  });

  it('closes at once when every thought was already done', async () => {
    const dumpId = await seed(['Done already']);
    const [t] = await getThoughts(dumpId);
    if (t?.id === undefined) throw new Error('no thought');
    await chooseOutcome(t.id, 'release', true);
    await saveResponse(t.id, { kind: 'release' });
    const onSorted = vi.fn();
    render(<Harness dumpId={dumpId} onSorted={onSorted} />);
    await waitFor(() => {
      expect(onSorted).toHaveBeenCalledOnce();
    });
    expect((await db.dumps.get(dumpId))?.status).toBe('sorted');
  });
});

describe('Sort and an entry changed in History', () => {
  /** Leaves on a card, changes the entry, and comes back with the place the app remembers. */
  async function comeBackAfter(change: (ids: number[]) => Promise<unknown>) {
    const dumpId = await seed(['Slides for Monday', 'Rent is due', 'Call home']);
    const ids = (await getThoughts(dumpId)).map((t) => t.id ?? 0);
    let at: SortAt | null = null;
    const props = {
      dumpId,
      onBack: vi.fn(),
      onSorted: vi.fn(),
      onLeave: vi.fn(),
      onGone: vi.fn(),
      onSafetyQuestion: vi.fn(),
      mayPretend: true,
    };
    function Remembering() {
      const [place, setPlace] = useState<SortAt | null>(at);
      const move = (next: SortAt) => {
        at = next;
        setPlace(next);
      };
      return <SortScreen {...props} at={place} onPlace={move} onMove={move} />;
    }
    const first = render(<Remembering />);
    await screen.findByRole('heading', { name: 'Thought 1 of 3' });
    await chooseOutcome(ids[0] ?? 0, 'release', true);
    await saveResponse(ids[0] ?? 0, { kind: 'release' });
    first.unmount();
    at = { index: 1, thoughtId: ids[1] ?? 0, view: 'card' };
    await change(ids);
    render(<Remembering />);
  }

  it('stays with the same thought when an earlier one was deleted', async () => {
    await comeBackAfter((ids) => deleteThought(ids[0] ?? 0));
    expect(await screen.findByRole('heading', { name: 'Thought 1 of 2' })).toBeInTheDocument();
    expect(screen.getByText('Rent is due')).toBeInTheDocument();
  });

  it('goes to the next open one when its own thought was deleted', async () => {
    await comeBackAfter((ids) => deleteThought(ids[1] ?? 0));
    expect(await screen.findByRole('heading', { name: 'Thought 2 of 2' })).toBeInTheDocument();
    expect(screen.getByText('Call home')).toBeInTheDocument();
  });
});
