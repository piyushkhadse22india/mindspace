import {
  joinShared,
  parseLaunch,
  withoutCaptureParams,
  type LaunchCapture,
  type SharedParts,
} from '../domain/capture';

/**
 * What the shortcut or share target brought in, held in memory only (ADR 0013). It is never
 * written anywhere by this module: the Unload screen takes it once it is showing, which with the
 * app lock on is only after unlocking, so the words are stored sealed like any other draft.
 */
let pending: Promise<LaunchCapture> | null = null;

/** How long to wait for the worker to hand over a share before saying it didn't arrive. */
const HANDOVER_TIMEOUT_MS = 3_000;

const LOST: LaunchCapture = { text: '', lost: true };

function isSharedParts(value: unknown): value is SharedParts {
  return typeof value === 'object' && value !== null;
}

/** Asks the service worker for the words it received. It forgets them as it answers. */
async function takeFromWorker(container: ServiceWorkerContainer | undefined) {
  const worker = container?.controller ?? (await container?.ready)?.active;
  if (!worker) return LOST;
  return new Promise<LaunchCapture>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (event: MessageEvent) => {
      port1.close();
      resolve(isSharedParts(event.data) ? joinShared(event.data) : LOST);
    };
    worker.postMessage({ type: 'TAKE_SHARED' }, [port2]);
  });
}

/** Reads the launch address once, at start-up, and removes the flag from it. */
export function readLaunchCapture(win: Window = window): void {
  const launch = parseLaunch(win.location.search);
  const cleaned = withoutCaptureParams(win.location.href);
  if (cleaned !== win.location.pathname + win.location.search + win.location.hash) {
    try {
      win.history.replaceState(win.history.state, '', cleaned);
    } catch {
      // Some embedded browsers refuse replaceState; the flag alone says nothing private.
    }
  }
  if (launch === 'shortcut') pending = Promise.resolve({ text: '' });
  if (launch === 'shared') {
    pending = Promise.race([
      takeFromWorker(win.navigator.serviceWorker),
      new Promise<LaunchCapture>((resolve) => {
        setTimeout(() => {
          resolve(LOST);
        }, HANDOVER_TIMEOUT_MS);
      }),
    ]).catch(() => LOST);
  }
}

/** Whether the shortcut or a share opened the app and Unload hasn't taken it yet. */
export function hasLaunchCapture(): boolean {
  return pending !== null;
}

/** Hands over the launch capture, once. */
export function takeLaunchCapture(): Promise<LaunchCapture> | null {
  const found = pending;
  pending = null;
  return found;
}

/** Forgets anything waiting: after an erase, words shared before it must not reappear. */
export function discardLaunchCapture(): void {
  pending = null;
}

/** For tests. */
export function setLaunchCapture(next: LaunchCapture | null): void {
  pending = next ? Promise.resolve(next) : null;
}
