import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { loadHapticsPreference, resetHapticsForTests, setHapticsPreference, tap } from './haptics';

afterEach(() => {
  resetHapticsForTests();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'vibrate');
});
/** Replaces navigator.vibrate for one test (restored in afterEach). */
function setVibrate(value: unknown) {
  Object.defineProperty(navigator, 'vibrate', { value, configurable: true, writable: true });
}

describe('haptics gate', () => {
  it('never vibrates unless the person turned it on', async () => {
    const vibrate = vi.fn();
    setVibrate(vibrate);
    expect(await loadHapticsPreference()).toBe(false);
    tap();
    expect(vibrate).not.toHaveBeenCalled();

    await setHapticsPreference(true);
    tap();
    expect(vibrate).toHaveBeenCalledWith(8);
    resetHapticsForTests();
    expect(await loadHapticsPreference()).toBe(true);

    await db.settings.put({ key: 'haptics', value: 'yes' });
    expect(await loadHapticsPreference()).toBe(false);
  });

  it('is safe where vibration is missing or refused', async () => {
    await setHapticsPreference(true);
    setVibrate(undefined);
    expect(() => {
      tap();
    }).not.toThrow();
    setVibrate(() => {
      throw new Error('blocked');
    });
    expect(() => {
      tap();
    }).not.toThrow();
  });
});
