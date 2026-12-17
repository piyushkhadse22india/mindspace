import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from '../../data/appLock';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { saveResponse } from '../../data/responses';
import { chooseOutcome, getThoughts, saveThoughts } from '../../data/thoughts';
import { HistoryScreen, snippet } from './HistoryScreen';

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
    const slides = await screen.findByRole('combobox', { name: 'Way out Slides for Monday.' });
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
    expect(await screen.findByText('Felt anxious · Grounded with 5-4-3-2-1')).toBeInTheDocument();
    expect(screen.getAllByText(/Grounded with 5-4-3-2-1/)).toHaveLength(1);
  });
});

describe('History: top actions (UX-10)', () => {
  it('offers a clear way to put something down and to Your data', async () => {
    const user = userEvent.setup();
    const { onPutDown, onOpenData } = renderHistory();
    await user.click(await screen.findByRole('button', { name: 'Put something down' }));
    expect(onPutDown).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: /^Your data/ }));
    expect(onOpenData).toHaveBeenCalledOnce();
    // Both sit above the list, right under the title.
    const title = screen.getByRole('heading', { name: 'History', level: 1 });
    const everything = screen.getByRole('heading', { name: 'Everything' });
    const data = screen.getByRole('button', { name: /^Your data/ });
    expect(title.compareDocumentPosition(data) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      data.compareDocumentPosition(everything) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe('History: delete (A11Y-2, A11Y-10)', () => {
  it('names each Delete by its words, and moves focus sensibly at every step', async () => {
    const user = userEvent.setup();
    await saveDump('Older worry about the exam results', 'typed');
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0, 30)); // same minute: names must still differ
    await saveDump('Newer worry about the rent', 'typed');
    renderHistory();
    const newer = await screen.findByRole('button', {
      name: /^Delete the entry from .*: “Newer worry about the rent”$/,
    });
    expect(
      screen.getByRole('button', { name: /“Older worry about the exam…”$/ }),
    ).toBeInTheDocument();

    await user.click(newer);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /“Newer worry about the rent”$/ })).toHaveFocus();
    });

    await user.click(screen.getByRole('button', { name: /“Newer worry about the rent”$/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    // Focus moves to the next entry's heading, never to <body>.
    const older = await screen.findByText('Older worry about the exam results');
    const entry = older.closest('li');
    if (!entry) throw new Error('no entry');
    await waitFor(() => {
      expect(within(entry).getByRole('heading', { level: 3 })).toHaveFocus();
    });
    expect(screen.getByRole('status')).toHaveTextContent('Deleted.');

    await user.click(screen.getByRole('button', { name: /“Older worry about the exam…”$/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Everything' })).toHaveFocus();
    });
    expect(await db.dumps.count()).toBe(0);
  });
});
