import { parseLaunchCapture, withoutCaptureParams, type LaunchCapture } from '../domain/capture';

/**
 * What the shortcut or share target brought in, held in memory only (ADR 0013). It is never
 * written anywhere by this module: the Unload screen takes it once it is showing, which with the
 * app lock on is only after unlocking, so the words are stored sealed like any other draft.
 */
let pending: LaunchCapture | null = null;

/**
 * Reads the launch address once, at start-up, and removes the capture parameters from it at
 * once, so shared words don't stay in the address bar, the history entry or a reload.
 */
export function readLaunchCapture(win: Window = window): void {
  const found = parseLaunchCapture(win.location.search);
  if (!found) return;
  pending = found;
  try {
    win.history.replaceState(win.history.state, '', withoutCaptureParams(win.location.href));
  } catch {
    // Some embedded browsers refuse replaceState; the words are still only in memory.
  }
}

/** Hands over the launch capture, once. */
export function takeLaunchCapture(): LaunchCapture | null {
  const found = pending;
  pending = null;
  return found;
}

/** For tests. */
export function setLaunchCapture(next: LaunchCapture | null): void {
  pending = next;
}
