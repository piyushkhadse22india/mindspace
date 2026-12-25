import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from '../../data/appLock';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { saveResponse } from '../../data/responses';
import { chooseOutcome, getThoughts, saveThoughts } from '../../data/thoughts';
import { HistoryScreen } from './HistoryScreen';
import { snippet } from './snippet';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
  resetLockState('disabled');
});
afterEach(() => {
  vi.useRealTimers();
});

async function seed() {
  const id = await saveDump('Slides for Monday. Rent is due.', 'typed');
  await saveThoughts(id, ['Slides for Monday.', 'Rent is due.']);
  const [a] = await getThoughts(id);
  if (a?.id === undefined) throw new Error('no thoughts');
  await chooseOutcome(a.id, 'plan', true);
  return id;
}

function renderHistory(props: Partial<Parameters<typeof HistoryScreen>[0]> = {}) {
  const onSort = vi.fn();
  const onOpenData = vi.fn();
  const onPutDown = vi.fn();
  render(
    <HistoryScreen onSort={onSort} onOpenData={onOpenData} onPutDown={onPutDown} {...props} />,
  );
  return { onSort, onOpenData, onPutDown };
}

describe('snippet', () => {
  it('keeps the first five words', () => {
    expect(snippet('  one two  three four five six ')).toBe('one two three four five…');
    expect(snippet('just this')).toBe('just this');
  });
});

describe('History: way out selects (A11Y-10)', () => {
  it('names each select for its thought, and says when a way out changes', async () => {
    const user = userEvent.setup();
    await seed();
    renderHistory();
    // Several can be open at once.
    await user.click(await screen.findByRole('button', { name: 'Slides for Monday. Plan' }));
    await user.click(screen.getByRole('button', { name: 'Rent is due. Not sorted yet' }));
    const slides = screen.getByRole('combobox', { name: 'Way out Slides for Monday.' });
    expect(screen.getByRole('combobox', { name: 'Way out Rent is due.' })).toBeInTheDocument();
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    await user.selectOptions(slides, 'Release');
    await waitFor(() => {
      expect(status).toHaveTextContent('Way out changed to Release.');
    });
  });
});

describe('History: Soothe details', () => {
  it('says when a thought was grounded with 5-4-3-2-1, and not when grounding stopped', async () => {
    const user = userEvent.setup();
    const id = await saveDump('Racing mind. Can’t sleep.', 'typed');
    await saveThoughts(id, ['Racing mind.', 'Can’t sleep.']);
    const [a, b] = await getThoughts(id);
    if (a?.id === undefined || b?.id === undefined) throw new Error('no thoughts');
    await chooseOutcome(a.id, 'soothe', true);
    await saveResponse(a.id, {
      kind: 'soothe',
      feeling: 'anxious',
      breathed: null,
      grounded: true,
    });
    await chooseOutcome(b.id, 'soothe', true);
    await saveResponse(b.id, { kind: 'soothe', feeling: null, breathed: null, grounded: false });
    renderHistory();
    await user.click(await screen.findByRole('button', { name: 'Racing mind. Soothe' }));
    await user.click(screen.getByRole('button', { name: 'Can’t sleep. Soothe' }));
    expect(screen.getByText('Felt anxious')).toBeInTheDocument();
    expect(screen.getAllByText(/Grounded with 5-4-3-2-1/)).toHaveLength(1);
  });
});

describe('History: top actions (UX-10)', () => {
  it('offers a clear way to put something down and to Your data', async () => {
    const user = userEvent.setup();
    await seed();
    const { onPutDown, onOpenData } = renderHistory();
    await screen.findByRole('heading', { name: 'Today' });
    await user.click(await screen.findByRole('button', { name: 'Put something down' }));
    expect(onPutDown).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: /^Your data/ }));
    expect(onOpenData).toHaveBeenCalledOnce();
    // Both sit above the list, right under the title.
    const title = screen.getByRole('heading', { name: 'History', level: 1 });
    const today = screen.getByRole('heading', { name: 'Today' });
    const data = screen.getByRole('button', { name: /^Your data/ });
    expect(title.compareDocumentPosition(data) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(data.compareDocumentPosition(today) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('History: delete (A11Y-2, A11Y-10)', () => {
  it('names each Delete by its words, and moves focus sensibly at every step', async () => {
    const user = userEvent.setup();
    await saveDump('Older worry about the exam results', 'typed');
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0, 30)); // same minute: names must still differ
    await saveDump('Newer worry about the rent', 'typed');
    renderHistory();
    // Delete waits behind the entry it belongs to, away from a stray tap.
    await user.click(await screen.findByRole('button', { name: /^Newer worry about the rent/ }));
    await user.click(screen.getByRole('button', { name: /^Older worry about the exam results/ }));
    const newer = screen.getByRole('button', {
      name: /^Delete this entry from .*: “Newer worry about the rent”$/,
    });
    expect(
      screen.getByRole('button', { name: /^Delete.*“Older worry about the exam…”$/ }),
    ).toBeInTheDocument();

    await user.click(newer);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /^Delete.*“Newer worry about the rent”$/ }),
      ).toHaveFocus();
    });

    await user.click(
      screen.getByRole('button', { name: /^Delete.*“Newer worry about the rent”$/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    // Focus moves to the next entry's heading, never to <body>.
    const older = await screen.findByText('Older worry about the exam results');
    const entry = older.closest<HTMLElement>('.entry-card');
    if (!entry) throw new Error('no entry');
    await waitFor(() => {
      expect(within(entry).getByRole('heading', { level: 3 })).toHaveFocus();
    });
    expect(screen.getByRole('status')).toHaveTextContent('Deleted.');

    await user.click(
      screen.getByRole('button', { name: /^Delete.*“Older worry about the exam…”$/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'History' })).toHaveFocus();
    });
    expect(await db.dumps.count()).toBe(0);
  });
});

describe('History: correct or delete one thought (R24)', () => {
  const open = async (name: string) => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name }));
    return user;
  };

  it('edits the words in place, saves them and says so', async () => {
    await seed();
    renderHistory();
    const user = await open('Slides for Monday. Plan');
    await user.click(screen.getByRole('button', { name: 'Edit words: “Slides for Monday.”' }));
    const box = screen.getByRole('textbox', { name: 'Edit words' });
    expect(box).toHaveFocus();
    expect(box).toHaveValue('Slides for Monday.');
    await user.clear(box);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.type(box, 'Slides for Tuesday.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Edit words: “Slides for Tuesday.”' }),
      ).toHaveFocus();
    });
    expect(screen.getByRole('status')).toHaveTextContent('Saved.');
    expect(screen.getByRole('button', { name: 'Slides for Tuesday. Plan' })).toBeInTheDocument();
  });

  it('Cancel changes nothing', async () => {
    await seed();
    renderHistory();
    const user = await open('Rent is due. Not sorted yet');
    await user.click(screen.getByRole('button', { name: /^Edit words/ }));
    await user.type(screen.getByRole('textbox', { name: 'Edit words' }), ' Or is it?');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('button', { name: 'Rent is due. Not sorted yet' }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Edit words/ })).toHaveFocus();
    });
  });

  it('keeps what was typed when it can’t be saved', async () => {
    const id = await seed();
    renderHistory();
    const user = await open('Rent is due. Not sorted yet');
    await user.click(screen.getByRole('button', { name: /^Edit words/ }));
    const box = screen.getByRole('textbox', { name: 'Edit words' });
    await user.type(box, ' Again.');
    const update = vi.spyOn(db, 'transaction').mockRejectedValueOnce(new Error('full'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Your words are still here/)).toBeInTheDocument();
    expect(box).toHaveValue('Rent is due. Again.');
    update.mockRestore();
    expect((await getThoughts(id)).map((t) => t.text)).toContain('Rent is due.');
  });

  it('asks before deleting one thought, and leaves the others', async () => {
    const id = await seed();
    renderHistory();
    const user = await open('Slides for Monday. Plan');
    await user.click(screen.getByRole('button', { name: /^Delete this thought/ }));
    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Delete this thought/ })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: /^Delete this thought/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Rent is due. Not sorted yet' })).toHaveFocus();
    });
    expect(screen.getByRole('status')).toHaveTextContent('Thought deleted.');
    // The one that is left didn't open because its neighbour had been.
    expect(screen.getByRole('button', { name: /^Rent is due/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect((await getThoughts(id)).map((t) => t.text)).toEqual(['Rent is due.']);
  });

  it('offers no "Delete this thought" for an entry’s only thought: deleting the entry does that', async () => {
    const id = await saveDump('Just this.', 'typed');
    await saveThoughts(id, ['Just this.']);
    renderHistory();
    await open('Just this. Not sorted yet');
    expect(screen.queryByRole('button', { name: /^Delete this thought/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Delete this entry/ })).toBeInTheDocument();
  });

  it('asks the safety question only when the new words call for it', async () => {
    await seed();
    const onSafetyQuestion = vi.fn();
    renderHistory({ onSafetyQuestion });
    const user = await open('Rent is due. Not sorted yet');
    const change = async (to: string) => {
      await user.click(await screen.findByRole('button', { name: /^Edit words/ }));
      const box = screen.getByRole('textbox', { name: 'Edit words' });
      await user.clear(box);
      await user.type(box, to);
      await user.click(screen.getByRole('button', { name: 'Save' }));
    };
    await change('Rent is late.');
    await screen.findByRole('button', { name: /^Rent is late/ });
    expect(onSafetyQuestion).not.toHaveBeenCalled();
    await change('I want to die');
    await waitFor(() => {
      expect(onSafetyQuestion).toHaveBeenCalledOnce();
    });
  });
});

describe('History: a calm list by day (U9)', () => {
  async function entries(count: number) {
    for (let i = 0; i < count; i++) {
      vi.setSystemTime(new Date(2026, 11, 16 - i, 11, 0));
      await saveDump(`Worry number ${String(i + 1)}`, 'typed');
    }
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
  }

  it('groups entries under Today, Yesterday and dates, newest first', async () => {
    await entries(3);
    renderHistory();
    await screen.findByRole('heading', { name: 'Today' });
    const days = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(days.slice(0, 2)).toEqual(['Today', 'Yesterday']);
    expect(days[2]).toMatch(/December/);
    expect(document.body).not.toHaveTextContent(/\b3 (entries|thoughts)\b/);
  });

  it('offers search only from five entries, and keeps it while a search is on', async () => {
    const user = userEvent.setup();
    await entries(4);
    renderHistory();
    await screen.findByRole('heading', { name: 'Today' });
    expect(screen.queryByRole('searchbox')).toBeNull();

    await saveDump('Worry number five', 'typed');
    await user.type(await screen.findByRole('searchbox', { name: 'Search your thoughts' }), 'five');
    await user.click(screen.getByRole('button', { name: /^Worry number five/ }));
    await user.click(screen.getByRole('button', { name: /^Delete this entry/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Nothing matches “five”.')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('five');
  });

  it('names the outcome in words, and what an entry with several thoughts would lose', async () => {
    const user = userEvent.setup();
    await seed();
    renderHistory();
    await user.click(await screen.findByRole('button', { name: 'Slides for Monday. Plan' }));
    await user.click(screen.getByRole('button', { name: /^Delete the whole entry/ }));
    expect(screen.getByRole('group', { name: 'Confirm delete' })).toHaveTextContent(
      'Delete the whole entry, with all its thoughts? It can’t be undone.',
    );
  });

  it('shows planned time and the check-in result in the details', async () => {
    const user = userEvent.setup();
    const id = await seed();
    const [a] = await getThoughts(id);
    if (a?.id === undefined) throw new Error('no thoughts');
    const plannedFor = new Date(2026, 11, 17, 9).getTime();
    await saveResponse(a.id, { kind: 'plan', plannedFor });
    await db.thoughts.update(a.id, { checkIn: 'done' });
    renderHistory();
    await user.click(await screen.findByRole('button', { name: 'Slides for Monday. Plan' }));
    expect(screen.getByText(/^Planned: Tomorrow at 9:00/)).toBeInTheDocument();
    expect(screen.getByText('Came back to it: done')).toBeInTheDocument();
  });

  it('asks the safety question first when an unsorted entry needs it', async () => {
    const user = userEvent.setup();
    await saveDump('Sometimes I want to die.', 'typed');
    const { onSort } = renderHistory();
    await user.click(await screen.findByRole('button', { name: 'Sort this' }));
    expect(onSort).toHaveBeenCalledWith(
      expect.objectContaining({ separated: false, needsSafetyCheck: true }),
    );
  });

  it('has a kind empty state with one button', async () => {
    const { onPutDown } = renderHistory();
    const user = userEvent.setup();
    expect(
      await screen.findByText('Nothing here yet. What you put down will show up here.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Put something down' }));
    expect(onPutDown).toHaveBeenCalledOnce();
  });
});

describe('History: a row that is being changed', () => {
  async function seedMany() {
    for (const text of ['One', 'Two', 'Three', 'Four']) await saveDump(text, 'typed');
    const id = await saveDump('Priya is upset. Rent is due.', 'typed');
    await saveThoughts(id, ['Priya is upset.', 'Rent is due.']);
    return id;
  }

  it('stays, with focus, when its new words no longer match the search', async () => {
    const user = userEvent.setup();
    await seedMany();
    renderHistory();
    const search = await screen.findByRole('searchbox');
    await user.type(search, 'Priya');
    await user.click(await screen.findByRole('button', { name: /^Priya is upset\./ }));
    await user.click(screen.getByRole('button', { name: /^Edit words/ }));
    const field = screen.getByRole('textbox', { name: 'Edit words' });
    await user.clear(field);
    await user.type(field, 'Sam has not replied.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Edit words: “Sam has/ })).toHaveFocus();
    });
    // The next search starts afresh.
    await user.type(search, 'x');
    expect(await screen.findByText(/^Nothing matches/)).toBeInTheDocument();
  });

  it('leaves focus on the next thought when the one that matched is deleted', async () => {
    const user = userEvent.setup();
    await seedMany();
    renderHistory();
    await user.type(await screen.findByRole('searchbox'), 'upset');
    await user.click(await screen.findByRole('button', { name: /^Priya is upset\./ }));
    await user.click(screen.getByRole('button', { name: /^Delete this thought/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Rent is due\./ })).toHaveFocus();
    });
  });

  it('keeps a correction that was left unfinished, until it is saved or cancelled', async () => {
    const user = userEvent.setup();
    await seed();
    const first = render(<HistoryScreen onSort={vi.fn()} onOpenData={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: /^Rent is due\./ }));
    await user.click(screen.getByRole('button', { name: /^Edit words/ }));
    await user.type(screen.getByRole('textbox', { name: 'Edit words' }), ' On Friday');
    // Off to Help now, say.
    first.unmount();

    const second = render(<HistoryScreen onSort={vi.fn()} onOpenData={vi.fn()} />);
    expect(await screen.findByRole('textbox', { name: 'Edit words' })).toHaveValue(
      'Rent is due. On Friday',
    );
    expect(screen.getByRole('heading', { name: 'History' })).toHaveFocus();
    // Sorting would start from the old words, so that waits.
    expect(screen.queryByRole('button', { name: 'Sort this' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Edit words/ })).toHaveFocus();
    });
    expect(screen.getByRole('button', { name: 'Sort this' })).toBeInTheDocument();
    second.unmount();

    render(<HistoryScreen onSort={vi.fn()} onOpenData={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /^Rent is due\. Not/ })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Edit words' })).toBeNull();
    expect(await db.drafts.get('edits')).toBeUndefined();
  });
});
