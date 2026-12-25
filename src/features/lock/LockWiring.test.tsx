import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import * as appLock from '../../data/appLock';
import { enableAppLock, lockNow, PasscodePausedError } from '../../data/appLock';
import { db } from '../../data/db';
import { saveDump } from '../../data/dumps';
import { getSafetyPlan, saveSafetyPlan } from '../../data/safetyPlan';
import { MIN_LOCK_ITERATIONS } from '../../lib/appLockCrypto';
import { DataScreen } from '../data/DataScreen';
import * as backup from '../../data/backup';
import { AppLockSettings } from './AppLockSettings';
import { useAutoLock, AUTO_LOCK_AFTER_MS } from './useLockStatus';

// Wiring of the security team's data-layer fixes into the lock UI (release review).
const PASS = 'correct horse';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function lockedApp() {
  await saveDump('A private worry about money', 'typed');
  await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
  lockNow();
  render(<App />);
  return screen.findByRole('heading', { name: 'Mindspace is locked' });
}

describe('lock screen wiring', () => {
  it('QA-6: erasing after a forgotten passcode keeps the safety plan', async () => {
    const user = userEvent.setup();
    await saveSafetyPlan({ contactName: 'Asha', contactPhone: '9876543210', helps: ['Walk'] });
    await lockedApp();
    await user.click(screen.getByRole('button', { name: 'Forgot your passcode?' }));
    await user.click(screen.getByRole('button', { name: 'Erase everything and start over' }));
    await user.click(screen.getByRole('button', { name: 'Yes, erase everything' }));
    await waitFor(async () => {
      expect(await db.dumps.count()).toBe(0);
    });
    expect((await getSafetyPlan())?.contactName).toBe('Asha');
  });

  it('SEC-8: a persisted passcode pause shows as a wait, not an error', async () => {
    const user = userEvent.setup();
    await lockedApp();
    vi.spyOn(appLock, 'unlock').mockRejectedValueOnce(new PasscodePausedError(5000));
    await user.type(screen.getByLabelText('Passcode', { exact: true }), 'anything');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(
      await screen.findByText('Please wait 5 seconds before trying again.'),
    ).toBeInTheDocument();
  });

  it('SEC-8 / QA-5: a pause still running after a reload disables Unlock and says how long', async () => {
    await saveDump('A private worry', 'typed');
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    // Three misses just now, stored by the data layer (as before a reload).
    await db.settings.put({
      key: 'passcodeAttempts',
      value: { failures: 3, lastFailureAt: Date.now() },
    });
    lockNow();
    render(<App />);
    expect(
      await screen.findByText(/^Please wait 1 second before trying again\.$/),
    ).toBeInTheDocument();
    await userEvent.setup().type(screen.getByLabelText('Passcode'), PASS);
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();
  });

  it('SEC-14: a damaged lock says so plainly and leads to the erase that keeps the plan', async () => {
    const user = userEvent.setup();
    await saveSafetyPlan({ contactName: 'Asha', contactPhone: '9876543210', helps: ['Walk'] });
    await db.settings.put({ key: 'appLock', value: { garbage: true } });
    render(<App />);
    expect(await screen.findByText(/the lock is damaged, so no passcode/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Erase and start over' }));
    const confirm = screen.getByRole('group', { name: 'Confirm erase everything' });
    expect(confirm).toHaveTextContent('Your safety plan stays');
    await user.click(screen.getByRole('button', { name: 'Yes, erase everything' }));
    await waitFor(async () => {
      expect(await db.settings.get('appLock')).toBeUndefined();
    });
    expect((await getSafetyPlan())?.contactName).toBe('Asha');
  });
});

describe('app lock settings wiring', () => {
  it('SEC-8: shows a pause on Change passcode as a wait, not "Something went wrong"', async () => {
    const user = userEvent.setup();
    await enableAppLock(PASS, db, MIN_LOCK_ITERATIONS);
    vi.spyOn(appLock, 'changePasscode').mockRejectedValueOnce(new PasscodePausedError(2000));
    render(<AppLockSettings />);
    await user.click(await screen.findByRole('button', { name: 'Change passcode' }));
    await user.type(screen.getByLabelText('Current passcode'), 'not it');
    await user.type(screen.getByLabelText('New passcode'), 'brand new code');
    await user.type(screen.getByLabelText('Type the new passcode again'), 'brand new code');
    await user.click(screen.getByRole('button', { name: 'Save new passcode' }));
    expect(
      await screen.findByText('Please wait 2 seconds before trying again.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Something went wrong/)).toBeNull();
  });
});

describe('restore wiring', () => {
  it('SEC-11: restores through restoreBackupFile, which checks the size before reading', async () => {
    const user = userEvent.setup();
    const spy = vi
      .spyOn(backup, 'restoreBackupFile')
      .mockResolvedValueOnce({ added: 2, skipped: 0 });
    render(<DataScreen />);
    await user.click(await screen.findByRole('button', { name: /^Restore a backup/ }));
    const file = new File(['{}'], 'mindspace-backup.json', { type: 'application/json' });
    await user.upload(await screen.findByLabelText('Backup file'), file);
    await user.type(screen.getByLabelText('Its passphrase'), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('Added 2 entries.')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith(file, 'correct horse battery');
  });
});

describe('auto-lock wiring', () => {
  function Probe() {
    useAutoLock();
    return null;
  }
  function setVisibility(state: 'hidden' | 'visible') {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }

  it('SEC-6: locks only this tab after a long time away, never every tab', () => {
    const thisTab = vi.spyOn(appLock, 'lockThisTab');
    const everyTab = vi.spyOn(appLock, 'lockNow');
    render(<Probe />);
    setVisibility('hidden');
    vi.setSystemTime(Date.now() + AUTO_LOCK_AFTER_MS + 1000);
    setVisibility('visible');
    expect(thisTab).toHaveBeenCalledOnce();
    expect(everyTab).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });
});
