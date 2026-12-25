import { useLiveQuery } from 'dexie-react-hooks';
import { getCompanionTouch } from '../data/settings';

// The last known answer, so a screen that opens later doesn't start on the wrong one.
let last = true;

async function read(): Promise<boolean> {
  last = await getCompanionTouch().catch(() => true);
  return last;
}

/** Whether the companion may be touched ("Touch and vibration" in Your data). On unless switched off. */
export function useCompanionTouch(): boolean {
  return useLiveQuery(read, []) ?? last;
}

/** Test helper: forgets the last known answer. */
export function resetCompanionTouchForTests(): void {
  last = true;
}
