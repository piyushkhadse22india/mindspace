import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from '../../data/appLock';
import { db } from '../../data/db';
import { getSafetyPlan, removeSafetyPlan, saveSafetyPlan } from '../../data/safetyPlan';
import { HelpScreen } from './HelpScreen';

/** Focus moves just after the screen appears, so wait for it instead of checking once. */
async function expectFocus(element: HTMLElement) {
  await waitFor(() => {
    expect(element).toHaveFocus();
  });
}

const PLAN = {
  contactName: 'Asha',
  contactPhone: '+919876543210',
  helps: ['Walk outside', 'Music'],
};

// Most tests run with no app lock; the SEC-2 tests below set the lock state themselves.
beforeEach(() => {
  resetLockState('disabled');
});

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
    // Spaced for the eye, so a wrong digit is easy to spot (QA-13).
    expect(within(plan).getByText('+91 98765 43210')).toBeInTheDocument();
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

    await expectFocus(await screen.findByRole('heading', { name: 'Your plan' }));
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

describe('HelpScreen: the plan while Mindspace is locked (SEC-2, H-20, H-21)', () => {
  it('stays readable and callable, but changing it needs the passcode', async () => {
    const user = userEvent.setup();
    await saveSafetyPlan(PLAN);
    resetLockState('locked');
    const onBack = vi.fn();
    render(<HelpScreen onBack={onBack} />);
    const plan = await screen.findByRole('region', { name: 'Your plan' });
    expect(within(plan).getByRole('link', { name: 'Call Asha' })).toHaveAttribute(
      'href',
      'tel:+919876543210',
    );
    expect(within(plan).getByText('Walk outside')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit plan' })).toBeNull();
    // Unlocking goes through the lock screen (Back to Mindspace shows it).
    await user.click(within(plan).getByRole('button', { name: 'Unlock to change your plan' }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Call 14416' })).toBeInTheDocument();
  });

  it('cannot make a new plan while locked either', async () => {
    resetLockState('locked');
    render(<HelpScreen onBack={vi.fn()} />);
    expect(
      await screen.findByRole('button', { name: 'Unlock to change your plan' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make a plan' })).toBeNull();
  });

  it('closes an open editor if Mindspace locks while it is open', async () => {
    const user = userEvent.setup();
    await saveSafetyPlan(PLAN);
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Edit plan' }));
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    act(() => {
      resetLockState('locked');
    });
    expect(screen.queryByLabelText('Name')).toBeNull();
    expect(screen.getByRole('link', { name: 'Call Asha' })).toBeInTheDocument();
  });

  it('shows no edit control while the lock state is still unknown', async () => {
    await saveSafetyPlan(PLAN);
    resetLockState('unknown');
    render(<HelpScreen onBack={vi.fn()} />);
    expect(await screen.findByRole('link', { name: 'Call Asha' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit plan|Unlock to change/ })).toBeNull();
  });
});

describe('HelpScreen: focus and errors in the plan editor (A11Y-2, A11Y-6)', () => {
  it('moves focus to the first invalid field when saving fails validation', async () => {
    const user = userEvent.setup();
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Make a plan' }));
    await user.type(screen.getByLabelText('Name'), 'Asha');
    await user.type(screen.getByLabelText('Phone number'), 'call her');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Phone number')).toHaveFocus();
    });
  });

  it('keeps focus on a control through remove, keep and removed', async () => {
    const user = userEvent.setup();
    await saveSafetyPlan(PLAN);
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Edit plan' }));
    await user.click(screen.getByRole('button', { name: 'Remove plan' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Remove plan' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Remove plan' }));
    await user.click(screen.getByRole('button', { name: 'Remove plan' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Your plan' })).toHaveFocus();
    });
    expect(screen.getByRole('button', { name: 'Make a plan' })).toBeInTheDocument();
  });

  it('returns focus to "Your plan" when a new plan is cancelled', async () => {
    const user = userEvent.setup();
    render(<HelpScreen onBack={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Make a plan' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Your plan' })).toHaveFocus();
    });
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
