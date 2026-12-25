import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { saveDump } from '../data/dumps';
import { saveResponse } from '../data/responses';
import { getNightSetting, setNightSetting } from '../data/settings';
import { chooseOutcome, getThoughts, saveThoughts } from '../data/thoughts';
import { App } from './App';

function at(h: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, h, 0));
}

beforeEach(() => {
  at(12);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('night');
});

async function seedSorted() {
  const id = await saveDump('Slides for Monday. Rent is due.', 'typed');
  await saveThoughts(id, ['Slides for Monday.', 'Rent is due.']);
  const [a, b] = await getThoughts(id);
  if (a?.id === undefined || b?.id === undefined) throw new Error('no thoughts');
  await chooseOutcome(a.id, 'plan', true);
  await saveResponse(a.id, { kind: 'plan', plannedFor: new Date(2026, 11, 17, 9).getTime() });
  await chooseOutcome(b.id, 'act', true);
  await saveResponse(b.id, { kind: 'act', step: 'Open the bank app', stepDone: false });
  return id;
}

describe('History', () => {
  it('shows coming-up plans and every unload with its thoughts and responses', async () => {
    const user = userEvent.setup();
    await seedSorted();
    await saveDump('An unsorted worry about exams', 'typed');
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));

    expect(screen.getByRole('heading', { name: 'History', level: 1 })).toHaveFocus();
    expect(window.location.hash).toBe('#history');
    const comingUp = await screen.findByRole('region', { name: 'Coming up' });
    expect(within(comingUp).getByText(/^Tomorrow at 9:00/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Today', level: 2 })).toBeInTheDocument();
    const rent = screen.getByRole('button', { name: 'Rent is due. Act' });
    expect(rent).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Step: Open the bank app')).toBeNull();
    await user.click(rent);
    expect(rent).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Step: Open the bank app')).toBeInTheDocument();
    expect(screen.getByText('An unsorted worry about exams')).toBeInTheDocument();
  });

  it('searches across unloads, thoughts and steps', async () => {
    const user = userEvent.setup();
    await seedSorted();
    await saveDump('An unsorted worry about exams', 'typed');
    for (const text of ['One more', 'Two more', 'Three more']) await saveDump(text, 'typed');
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    await screen.findByText('An unsorted worry about exams');

    await user.type(screen.getByRole('searchbox', { name: 'Search your thoughts' }), 'BANK');
    expect(screen.queryByText('An unsorted worry about exams')).toBeNull();
    // The match is in the step, so that thought is open to show it; its neighbour stays closed.
    expect(screen.getByText('Step: Open the bank app')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Slides for Monday. Plan' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'holiday');
    expect(screen.getByText('Nothing matches “holiday”.')).toBeInTheDocument();
  });

  it('changes a way out', async () => {
    const user = userEvent.setup();
    await seedSorted();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(await screen.findByRole('button', { name: 'Slides for Monday. Plan' }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Way out Slides for Monday.' }),
      'Release',
    );
    await waitFor(async () => {
      expect((await db.thoughts.toArray())[0]?.outcome).toBe('release');
    });
  });

  it('deletes one unload after confirming', async () => {
    const user = userEvent.setup();
    await seedSorted();
    await saveDump('Keep this one', 'typed');
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(await screen.findByRole('button', { name: /^Keep this one/ }));
    await user.click(screen.getByRole('button', { name: /^Delete this entry from/ }));
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(await db.dumps.count()).toBe(2);
    await user.click(screen.getByRole('button', { name: /^Delete this entry from/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(async () => {
      expect(await db.dumps.count()).toBe(1);
    });
    // The newest was deleted; the live query refreshes the list a moment after the write.
    await waitFor(() => {
      expect(screen.queryByText('Keep this one')).toBeNull();
    });
  });

  it('starts sorting an unsorted unload from History', async () => {
    const user = userEvent.setup();
    await saveDump('Exam results come out on Friday.', 'typed');
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(await screen.findByRole('button', { name: 'Sort this' }));
    // A single thought can still be split or changed here.
    expect(await screen.findByRole('button', { name: 'Edit thought 1' })).toBeInTheDocument();
    expect(screen.getByText('Exam results come out on Friday.')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('shows whether a session felt lighter', async () => {
    const user = userEvent.setup();
    const id = await seedSorted();
    await db.dumps.update(id, { lighter: true });
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByText('Felt lighter afterwards.')).toBeInTheDocument();
  });

  it('UX-10: History offers a clear way back to put something down', async () => {
    const user = userEvent.setup();
    await saveDump('An earlier worry', 'typed');
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(await screen.findByRole('button', { name: 'Put something down' }));
    expect(
      await screen.findByRole('textbox', { name: /what’s on your mind/i }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('shows a calm empty state', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(
      await screen.findByText('Nothing here yet. What you put down will show up here.'),
    ).toBeInTheDocument();
  });
});

describe('Your data', () => {
  function stubDownloads() {
    const files: Blob[] = [];
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: (b: Blob) => {
        files.push(b);
        return 'blob:test';
      },
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    return files;
  }

  async function openData(user: ReturnType<typeof userEvent.setup>, ...rows: RegExp[]) {
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(screen.getByRole('button', { name: /Your data/ }));
    expect(screen.getByRole('heading', { name: 'Your data' })).toHaveFocus();
    for (const name of rows) await user.click(screen.getByRole('button', { name }));
  }

  it('backs up, then restores into an empty device', async () => {
    const user = userEvent.setup();
    const files = stubDownloads();
    await seedSorted();
    await openData(user, /^Back up/, /^Restore a backup/);

    const download = screen.getByRole('button', { name: 'Download encrypted backup' });
    await user.type(screen.getByLabelText(/^Passphrase/), 'short');
    expect(download).toBeDisabled();
    await user.clear(screen.getByLabelText(/^Passphrase/));
    await user.type(screen.getByLabelText(/^Passphrase/), 'a long passphrase');
    await user.type(screen.getByLabelText('Type it again'), 'a long passphrase!');
    expect(screen.getByText('The passphrases don’t match.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Type it again'), '{backspace}');
    await user.click(download);
    expect(
      await screen.findByText(/^Backup saved as mindspace-backup-2026-12-16\.json/),
    ).toBeInTheDocument();
    const backup = await files[0]?.text();
    expect(backup).not.toContain('Slides');

    await Promise.all([db.dumps.clear(), db.thoughts.clear()]);
    const file = new File([backup ?? ''], 'mindspace-backup.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText('Backup file'), file);
    await user.type(screen.getByLabelText('Its passphrase'), 'wrong passphrase');
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(
      await screen.findByText('That passphrase doesn’t open this backup.'),
    ).toBeInTheDocument();
    expect(await db.dumps.count()).toBe(0);

    await user.clear(screen.getByLabelText('Its passphrase'));
    await user.type(screen.getByLabelText('Its passphrase'), 'a long passphrase');
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('Added 1 entry.')).toBeInTheDocument();
    expect(await db.thoughts.count()).toBe(2);
  }, 30_000);

  it('says so when a file is not a backup', async () => {
    const user = userEvent.setup();
    await openData(user, /^Restore a backup/);
    await user.upload(screen.getByLabelText('Backup file'), new File(['hello'], 'notes.json'));
    await user.type(screen.getByLabelText('Its passphrase'), 'anything at all');
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('That file isn’t a Mindspace backup.')).toBeInTheDocument();
  });

  it('deletes everything after two steps', async () => {
    const user = userEvent.setup();
    await seedSorted();
    await openData(user);
    await user.click(screen.getByRole('button', { name: 'Delete everything' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await db.dumps.count()).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Delete everything' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete everything' }));
    expect(await screen.findByText('Everything has been deleted.')).toBeInTheDocument();
    expect(await db.dumps.count()).toBe(0);
  });

  it('changes the night mode setting', async () => {
    const user = userEvent.setup();
    await openData(user, /^Night mode/);
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Automatic' })).toBeChecked();
    });
    await user.click(screen.getByRole('radio', { name: 'Off' }));
    await waitFor(async () => {
      expect(await getNightSetting()).toBe('off');
    });
    // The row says where it stands without being opened.
    expect(await screen.findByRole('button', { name: 'Night mode Off' })).toBeInTheDocument();
  });
});

describe('Night mode', () => {
  it('dims, saves for the morning, and can still sort now', async () => {
    at(23);
    const user = userEvent.setup();
    render(<App />);
    expect(
      await screen.findByText('It’s late. Put it down, and leave the sorting for the morning.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(document.documentElement).toHaveClass('night');
    });
    await user.type(screen.getByRole('textbox'), 'Cannot sleep, thinking about work.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    expect(await screen.findByText('It’ll be here in the morning.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Help now' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sort it now instead' }));
    expect(
      await screen.findByRole('heading', { name: 'Here’s what you put down' }),
    ).toBeInTheDocument();
    // The whole app stays dim at night, except Help now, which looks the same at any hour (H-17).
    expect(document.documentElement).toHaveClass('night');
    await user.click(screen.getByRole('button', { name: 'Help now' }));
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass('night');
    });
  });

  it('still asks the safety question at night', async () => {
    at(2);
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'I want to die tonight.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    expect(
      await screen.findByRole('heading', { name: 'Can I check something?' }),
    ).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass('night');
  });

  it('does nothing at night when switched off', async () => {
    at(23);
    await setNightSetting('off');
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByRole('textbox'), 'Thinking about work.');
    await user.click(screen.getByRole('button', { name: 'Put it down' }));
    expect(
      await screen.findByRole('heading', { name: 'Here’s what you put down' }),
    ).toBeInTheDocument();
  });
});
