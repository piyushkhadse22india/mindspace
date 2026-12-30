import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CrashGuard } from './CrashGuard';

let broken = true;
function Fragile() {
  if (broken) throw new Error('could hold somebody’s words');
  return <p>Drawn</p>;
}
const guard = (at: string) => (
  <CrashGuard
    screen={at}
    fallback={(retry) => (
      <button type="button" onClick={retry}>
        Try again
      </button>
    )}
  >
    <Fragile />
  </CrashGuard>
);

beforeEach(() => {
  broken = true;
  // React reports what a guard caught.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('CrashGuard', () => {
  it('shows the fallback, and what it guards once that can be drawn again', async () => {
    const user = userEvent.setup();
    render(guard('one'));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    broken = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Drawn')).toBeInTheDocument();
  });

  it('starts afresh on another screen', () => {
    const { rerender } = render(guard('one'));
    broken = false;
    rerender(guard('one'));
    expect(screen.queryByText('Drawn')).toBeNull();
    rerender(guard('two'));
    expect(screen.getByText('Drawn')).toBeInTheDocument();
  });
});
