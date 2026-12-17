import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetLockState } from '../../data/appLock';
import { DataScreen } from './DataScreen';

beforeEach(() => {
  resetLockState('disabled');
});

describe('Your data: night mode (UX-29)', () => {
  it('uses short tiles that fit, with the hours in the hint', async () => {
    render(<DataScreen />);
    expect(await screen.findByRole('radio', { name: 'Automatic' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Off' })).toBeInTheDocument();
    expect(screen.getByText(/Late at night \(10 pm to 6 am\)/)).toBeInTheDocument();
  });
});

describe('Your data: backup errors (A11Y-7)', () => {
  it('links the mismatch error to the field and announces it from a mounted live region', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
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

describe('Your data: restore file picker (UX-29)', () => {
  it('shows its own button and file name instead of the browser text', async () => {
    const user = userEvent.setup();
    render(<DataScreen />);
    const input = await screen.findByLabelText('Backup file');
    expect(input).toHaveAttribute('type', 'file');
    expect(screen.getByText('Choose backup file')).toBeInTheDocument();
    expect(screen.getByText('No file yet')).toBeInTheDocument();
    await user.upload(input, new File(['{}'], 'mindspace-backup-2026-12-16.json'));
    expect(screen.getByText('mindspace-backup-2026-12-16.json')).toBeInTheDocument();
    expect(screen.queryByText('No file yet')).toBeNull();
  });
});

describe('Your data: delete everything (QA-6, UX-23, A11Y-2)', () => {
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
