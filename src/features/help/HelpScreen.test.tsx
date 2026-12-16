import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { db } from '../../data/db';
import { getSafetyPlan, removeSafetyPlan, saveSafetyPlan } from '../../data/safetyPlan';
import { HelpScreen } from './HelpScreen';

const PLAN = {
  contactName: 'Asha',
  contactPhone: '+919876543210',
  helps: ['Walk outside', 'Music'],
};

describe('HelpScreen: safety plan (safety-critical)', () => {
  it('offers to make a plan below the helplines when there is none', async () => {
    render(<HelpScreen onBack={vi.fn()} />);
    const make = await screen.findByRole('button', { name: 'Make a plan' });
    const tele = screen.getByRole('link', { name: 'Call 14416' });
    // The helplines come first in reading order (H-21).
    expect(tele.compareDocumentPosition(make) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows a saved plan between the urgent line and the helplines', async () => {
    await saveSafetyPlan(PLAN);
    render(<HelpScreen onBack={vi.fn()} />);
    const plan = await screen.findByRole('region', { name: 'Your plan' });
    expect(within(plan).getByRole('link', { name: 'Call Asha' })).toHaveAttribute(
      'href',
      'tel:+919876543210',
    );
    expect(within(plan).getByText('+919876543210')).toBeInTheDocument();
    expect(
      within(plan)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Walk outside', 'Music']);
    const tele = screen.getByRole('link', { name: 'Call 14416' });
    expect(plan.compareDocumentPosition(tele) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });

  it('makes a plan, normalising the phone number', async () => {
    const user = userEvent.setup();
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Make a plan' }));
    expect(screen.getByRole('heading', { name: 'Make your plan' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Call 14416' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'Asha');
    await user.type(screen.getByLabelText('Phone number'), '+91 98765-43210');
    await user.type(screen.getByLabelText('Thing that helps 1'), 'Walk outside');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));

    expect(await screen.findByRole('heading', { name: 'Your plan' })).toHaveFocus();
    expect(await getSafetyPlan()).toEqual({
      contactName: 'Asha',
      contactPhone: '+919876543210',
      helps: ['Walk outside'],
    });
  });

  it('explains an invalid phone number and saves nothing', async () => {
    const user = userEvent.setup();
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Make a plan' }));
    await user.type(screen.getByLabelText('Name'), 'Asha');
    await user.type(screen.getByLabelText('Phone number'), 'call her');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(screen.getByLabelText('Phone number')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Phone number')).toHaveAccessibleDescription(
      /Enter a phone number using digits/,
    );
    expect(await getSafetyPlan()).toBeNull();
  });

  it('asks for something when the plan is empty, and cancels without saving', async () => {
    const user = userEvent.setup();
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Make a plan' }));
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Add someone to call or something that helps.',
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('button', { name: 'Make a plan' })).toBeInTheDocument();
  });

  it('edits and removes a plan after confirming', async () => {
    const user = userEvent.setup();
    await saveSafetyPlan(PLAN);
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Edit plan' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Asha');
    await user.clear(screen.getByLabelText('Thing that helps 2'));
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    await waitFor(async () => {
      expect((await getSafetyPlan())?.helps).toEqual(['Walk outside']);
    });

    await user.click(await screen.findByRole('button', { name: 'Edit plan' }));
    await user.click(screen.getByRole('button', { name: 'Remove plan' }));
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(await getSafetyPlan()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Remove plan' }));
    await user.click(screen.getByRole('button', { name: 'Remove plan' }));
    expect(await screen.findByRole('button', { name: 'Make a plan' })).toBeInTheDocument();
    expect(await getSafetyPlan()).toBeNull();
  });

  it('keeps the form and says so when saving fails', async () => {
    const user = userEvent.setup();
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Make a plan' }));
    await user.type(screen.getByLabelText('Thing that helps 1'), 'Music');
    vi.spyOn(db.settings, 'put').mockRejectedValueOnce(new Error('disk'));
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t save your plan/);
    expect(screen.getByLabelText('Thing that helps 1')).toHaveValue('Music');
  });
});

describe('safety plan storage', () => {
  it('ignores a damaged stored plan and refuses to save an invalid one', async () => {
    await db.settings.put({
      key: 'safetyPlan',
      value: { contactName: 'X', contactPhone: 'tel:bad', helps: [] },
    });
    expect(await getSafetyPlan()).toBeNull();
    await expect(
      saveSafetyPlan({ contactName: 'X', contactPhone: '12', helps: [] }),
    ).rejects.toThrow();
    await saveSafetyPlan(PLAN);
    await removeSafetyPlan();
    expect(await getSafetyPlan()).toBeNull();
  });
});
