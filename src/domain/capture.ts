import { MAX_DUMP_LENGTH, normaliseDumpText } from './dump';

/**
 * Quick capture (roadmap F4, ADR 0013): the home-screen shortcut and the Android share target
 * open Mindspace with a query string. This module turns that query into plain text for the
 * Unload box. Everything in it is untrusted: it is only ever treated as text.
 */

/** The shortcut's flag: open Unload with the cursor in the box. */
export const CAPTURE_FLAG = 'capture';
/** The share target's parameters (manifest `share_target.params`). */
export const SHARE_PARAMS = ['title', 'text', 'url'] as const;

export interface LaunchCapture {
  /** Shared text, joined and normalised; empty when only the shortcut opened the app. */
  text: string;
}

/** Each part is cut early, so a huge parameter can't make the joining slow. */
function part(params: URLSearchParams, name: string): string {
  return normaliseDumpText((params.get(name) ?? '').slice(0, MAX_DUMP_LENGTH + 1));
}

/**
 * Reads a launch query (`location.search`). Returns null unless it came from the shortcut or the
 * share target. Shared parts are joined one per line, skipping a part already contained in
 * another (Android often repeats the link inside the text), and capped at the dump length.
 */
export function parseLaunchCapture(search: string): LaunchCapture | null {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }
  const fromShortcut = params.has(CAPTURE_FLAG);
  const fromShare = SHARE_PARAMS.some((name) => params.has(name));
  if (!fromShortcut && !fromShare) return null;

  const parts: string[] = [];
  for (const name of SHARE_PARAMS) {
    const value = part(params, name);
    if (!value || parts.some((p) => p.includes(value))) continue;
    // A later, longer part (the text) may contain an earlier one (the title): keep the longer.
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (value.includes(parts[i] ?? '')) parts.splice(i, 1);
    }
    parts.push(value);
  }
  return { text: normaliseDumpText(parts.join('\n')).slice(0, MAX_DUMP_LENGTH) };
}

/** The address without the capture parameters, so they don't linger in history or on reload. */
export function withoutCaptureParams(href: string): string {
  const url = new URL(href);
  for (const name of [CAPTURE_FLAG, ...SHARE_PARAMS]) url.searchParams.delete(name);
  return (
    url.pathname + (url.searchParams.size > 0 ? `?${url.searchParams.toString()}` : '') + url.hash
  );
}

function joinCaptured(existing: string, shared: string): string {
  if (!shared) return existing;
  const base = existing.trimEnd();
  return base ? `${base}\n\n${shared}` : shared;
}

/** Adds shared text below what is already in the box, within the dump length. */
export function appendCaptured(existing: string, shared: string): string {
  return joinCaptured(existing, shared).slice(0, MAX_DUMP_LENGTH);
}

/** Whether all of the shared text fits below what is already in the box. */
export function capturedFits(existing: string, shared: string): boolean {
  return joinCaptured(existing, shared).length <= MAX_DUMP_LENGTH;
}
