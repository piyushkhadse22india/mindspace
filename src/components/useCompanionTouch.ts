import { useLiveQuery } from 'dexie-react-hooks';
import { getCompanionTouch, getCompanionWears } from '../data/settings';
import type { Wears } from '../domain/companionPlay';

// The last known answer, so a screen that opens later doesn't start on the wrong one.
let last = true;

async function read(): Promise<boolean> {
  last = await getCompanionTouch().catch(() => true);
  return last;
}

/** Whether the companion may be touched ("Touch and vibration" in Settings). On unless switched off. */
export function useCompanionTouch(): boolean {
  return useLiveQuery(read, []) ?? last;
}

let lastWears: Wears = 'none';

async function readWears(): Promise<Wears> {
  lastWears = await getCompanionWears().catch(() => 'none' as const);
  return lastWears;
}

/** What it has on, wherever the person meets it (never on the lock screen or after a crisis). */
export function useCompanionWears(): Wears {
  return useLiveQuery(readWears, []) ?? lastWears;
}

/** Test helper: forgets the last known answers. */
export function resetCompanionTouchForTests(): void {
  last = true;
  lastWears = 'none';
}
