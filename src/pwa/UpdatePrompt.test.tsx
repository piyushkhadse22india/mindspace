import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpdatePrompt } from './UpdatePrompt';
import { setUpdateReady } from './updates';

afterEach(() => {
  act(() => {
    setUpdateReady(null);
  });
});

describe('UpdatePrompt', () => {
  it('stays hidden until an update is waiting', () => {
    render(<UpdatePrompt />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('applies the update only when Reload is tapped', async () => {
    const user = userEvent.setup();
    const apply = vi.fn();
    render(<UpdatePrompt />);
    act(() => {
      setUpdateReady(apply);
    });
    expect(screen.getByRole('status')).toHaveTextContent('A new version of Mindspace is ready.');
    expect(apply).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    expect(apply).toHaveBeenCalledOnce();
  });

  it('can be put off for later', async () => {
    const user = userEvent.setup();
    const apply = vi.fn();
    render(<UpdatePrompt />);
    act(() => {
      setUpdateReady(apply);
    });
    await user.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });

  it('waits while suppressed (Help now, the safety check), then shows (QA-7)', () => {
    const apply = vi.fn();
    const { rerender } = render(<UpdatePrompt suppressed />);
    act(() => {
      setUpdateReady(apply);
    });
    expect(screen.queryByRole('status')).toBeNull();
    rerender(<UpdatePrompt suppressed={false} />);
    expect(screen.getByRole('status')).toHaveTextContent('A new version of Mindspace is ready.');
    rerender(<UpdatePrompt suppressed />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });
});
