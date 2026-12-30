import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetLockState } from '../../data/appLock';
import { DataScreen } from './DataScreen';

beforeEach(() => {
  resetLockState('disabled');
});

const row = (name: RegExp) => screen.findByRole('button', { name });

describe('Settings: night mode (UX-29)', () => {
  it('uses short tiles that fit, with the hours in the hint', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    await user.click(await row(/^Night mode/));
    expect(await screen.findByRole('radio', { name: 'Automatic' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Off' })).toBeInTheDocument();
    expect(screen.getByText(/Late at night \(10 pm to 6 am\)/)).toBeInTheDocument();
  });
});

describe('Settings: report a problem', () => {
  it('is a plain link that says it is public, and hands nothing over', () => {
    render(<DataScreen />);
    const link = screen.getByRole('link', { name: 'Report it on GitHub' });
    expect(link).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/github\.com\/[^#]*problem\.yml$/),
    );
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText(/leave out anything private/)).toBeInTheDocument();
  });
});

describe('Settings: a row with work in progress', () => {
  it('stays open until its result is shown', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    const backUp = await row(/^Back up/);
    await user.click(backUp);
    await user.type(await screen.findByLabelText(/^Passphrase/), 'correct horse battery');
    await user.type(screen.getByLabelText('Type it again'), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: 'Download encrypted backup' }));
    expect(backUp).toHaveAttribute('aria-disabled', 'true');
    await user.click(backUp);
    expect(backUp).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText(/^(Backup saved as|Couldn’t make the backup)/)).toBeVisible();
    await waitFor(() => {
      expect(backUp).not.toHaveAttribute('aria-disabled');
    });
    await user.click(backUp);
    expect(backUp).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Settings: backup errors (A11Y-7)', () => {
  it('links the mismatch error to the field and announces it from a mounted live region', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    await user.click(await row(/^Back up/));
    const again = await screen.findByLabelText('Type it again');
    expect(again).not.toHaveAttribute('aria-invalid');
    const regions = document.querySelectorAll('.live-slot[aria-live="polite"]');
    expect(regions.length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText(/^Passphrase/), 'correct horse battery');
    await user.type(again, 'correct horse');
    expect(again).toHaveAttribute('aria-invalid', 'true');
    expect(again).toHaveAccessibleDescription('The passphrases don’t match.');
    const error = document.getElementById(again.getAttribute('aria-describedby') ?? '');
    expect(error).toHaveAttribute('aria-live', 'polite');
    expect([...regions]).toContain(error);

    await user.type(again, ' battery');
    expect(again).not.toHaveAttribute('aria-invalid');
    expect(error).toBeEmptyDOMElement();
  });
});

describe('Settings: restore file picker (UX-29)', () => {
  it('shows its own button and file name instead of the browser text', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    await user.click(await row(/^Restore a backup/));
    const input = await screen.findByLabelText('Backup file');
    expect(input).toHaveAttribute('type', 'file');
    expect(screen.getByText('Choose backup file')).toBeInTheDocument();
    expect(screen.getByText('No file yet')).toBeInTheDocument();
    await user.upload(input, new File(['{}'], 'mindspace-backup-2026-12-16.json'));
    expect(screen.getByText('mindspace-backup-2026-12-16.json')).toBeInTheDocument();
    expect(screen.queryByText('No file yet')).toBeNull();
  });
});

describe('Settings: delete everything (QA-6, UX-23, A11Y-2)', () => {
  it('says the safety plan goes too, and keeps focus on a sensible control', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    expect(await screen.findByRole('heading', { name: 'Start over' })).toBeInTheDocument();
    const open = screen.getByRole('button', { name: 'Delete everything' });
    await user.click(open);
    const panel = screen.getByRole('group', { name: 'Confirm delete everything' });
    expect(panel).toHaveTextContent('including your safety plan');
    expect(panel).not.toHaveTextContent(/unload/i);
    expect(panel).toHaveTextContent('every entry');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Delete everything' })).toHaveFocus();
    });
  });
});

describe('Settings: rows that open in place (U10)', () => {
  it('shows every setting with its state, all closed, and the storage warning in view', async () => {
    render(<DataScreen />);
    expect(await row(/^App lock Off$/)).toHaveAttribute('aria-expanded', 'false');
    expect(await row(/^Your companion No name$/)).toBeInTheDocument();
    expect(await row(/^Night mode Automatic$/)).toBeInTheDocument();
    expect(await row(/^Touch and vibration Touch on$/)).toBeInTheDocument();
    for (const button of screen.getAllByRole('button')) {
      expect(button).toHaveAttribute('aria-expanded', 'false');
    }
    expect(screen.getByText(/may clear Mindspace’s data/)).toHaveTextContent(
      'A backup keeps it safe.',
    );
    expect(screen.queryByLabelText('New passcode')).toBeNull();
  });

  it('Touch and vibration says what is on, as it changes', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    await user.click(await row(/^Touch and vibration Touch on$/));
    const touch = await screen.findByRole('checkbox', { name: 'Touch the companion' });
    await waitFor(() => {
      expect(touch).toBeEnabled();
    });
    await user.click(touch);
    expect(await row(/^Touch and vibration Off$/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Gentle vibration' }));
    expect(await row(/^Touch and vibration Vibration on$/)).toBeInTheDocument();
    await user.click(touch);
    expect(await row(/^Touch and vibration Both on$/)).toBeInTheDocument();
  });

  it('opens rows by keyboard, more than one at a time, and keeps focus on the row', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    const backup = await row(/^Back up/);
    backup.focus();
    await user.keyboard('{Enter}');
    expect(backup).toHaveAttribute('aria-expanded', 'true');
    expect(backup).toHaveFocus();
    const panel = screen.getByRole('group', { name: 'Back up' });
    expect(backup).toHaveAttribute('aria-controls', panel.id);
    await user.tab();
    expect(screen.getByLabelText(/^Passphrase/)).toHaveFocus();

    await user.click(await row(/^Night mode/));
    expect(screen.getByLabelText(/^Passphrase/)).toBeInTheDocument();
    await user.click(backup);
    expect(screen.queryByLabelText(/^Passphrase/)).toBeNull();
    expect(await screen.findByRole('radio', { name: 'Automatic' })).toBeInTheDocument();
  });

  it('says how to put something down fast', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    await user.click(await row(/^Put something down fast/));
    expect(
      screen.getByText(
        'Add Mindspace to your home screen. Press and hold its icon to put something down fast. On Android you can also share text to Mindspace.',
      ),
    ).toBeInTheDocument();
  });
});
