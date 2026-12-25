import { db, type MindspaceDB } from '../data/db';

/**
 * Opt-in haptics (Direction D). Off by default: research on distressed users favours subtle,
 * optional sensory feedback. When on, a tiny 8 ms tap confirms an answer or a touch of the
 * companion.
 */
const KEY = 'haptics';
let enabled = false;

export function hapticsEnabled(): boolean {
  return enabled;
}

export async function loadHapticsPreference(database: MindspaceDB = db): Promise<boolean> {
  try {
    enabled = (await database.settings.get(KEY))?.value === true;
  } catch {
    enabled = false;
  }
  return enabled;
}

export async function setHapticsPreference(on: boolean, database: MindspaceDB = db): Promise<void> {
  await database.settings.put({ key: KEY, value: on });
  enabled = on;
}

/** A tiny confirming vibration, only when the person turned haptics on and the device can. */
export function tap(ms = 8): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(ms);
  } catch {
    // Some browsers throw when vibration isn't allowed; haptics are never essential.
  }
}

/** Test helper: resets the in-memory preference. */
export function resetHapticsForTests(): void {
  enabled = false;
}
