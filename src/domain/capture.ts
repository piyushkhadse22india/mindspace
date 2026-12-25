import { MAX_DUMP_LENGTH, normaliseDumpText } from './dump';

/**
 * Quick capture (roadmap F4, ADR 0013): the home-screen shortcut and the Android share target.
 * The shortcut opens Mindspace with a flag in the address. A share is posted to the service
 * worker, which keeps the words in memory and hands them to the page: they are never part of an
 * address, so they reach neither the host nor the browser's history. Everything shared in is
 * untrusted: it is only ever treated as text.
 */

/** The flag in the launch address. */
export const CAPTURE_FLAG = 'capture';
/** Its value when a share is waiting in the service worker. */
export const CAPTURE_SHARED = 'shared';
/** The path, under the app's base, that the share target posts to. The worker answers it. */
export const SHARE_PATH = 'share';
/** The share target's parameters (manifest `share_target.params`). */
export const SHARE_PARAMS = ['title', 'text', 'url'] as const;

export type SharedParts = Partial<Record<(typeof SHARE_PARAMS)[number], string>>;

export interface LaunchCapture {
  /** Shared text, joined and normalised; empty when only the shortcut opened the app. */
  text: string;
  /** Set when the shared text was longer than one entry can hold and its end was cut. */
  truncated?: true;
  /** Set when something was shared but didn't arrive (the worker was stopped in between). */
  lost?: true;
}

/** How Mindspace was opened, from `location.search`; null for an ordinary launch. */
export function parseLaunch(search: string): 'shortcut' | 'shared' | null {
  const flag = new URLSearchParams(search).get(CAPTURE_FLAG);
  if (flag === null) return null;
  return flag === CAPTURE_SHARED ? 'shared' : 'shortcut';
}

/**
 * Characters nobody sees, and marks that change the direction of what follows. Text from another
 * app can hide words with them; joiners (U+200C, U+200D) stay, because scripts and emoji need them.
 */
const INVISIBLE = /[\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

/** Each part is cut early, so a huge part can't make the joining slow. */
function part(value: string): string {
  return normaliseDumpText(value.slice(0, MAX_DUMP_LENGTH + 1).replace(INVISIBLE, ''));
}

/** A cut never leaves half a character (an emoji is two units) at the end. */
function cut(text: string): string {
  return text.slice(0, MAX_DUMP_LENGTH).replace(/[\uD800-\uDBFF]$/, '');
}

/**
 * Joins the shared parts one per line, skipping a part already contained in another (Android
 * often repeats the link inside the text), capped at the dump length.
 */
export function joinShared(shared: SharedParts): LaunchCapture {
  // The words come from another app: anything that isn't text is left out.
  const raw = SHARE_PARAMS.map((name): unknown => shared[name]).filter(
    (v) => typeof v === 'string',
  );
  const parts: string[] = [];
  for (const value of raw.map(part)) {
    if (!value || parts.some((p) => p.includes(value))) continue;
    // A later, longer part (the text) may contain an earlier one (the title): keep the longer.
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (value.includes(parts[i] ?? '')) parts.splice(i, 1);
    }
    parts.push(value);
  }
  const text = normaliseDumpText(parts.join('\n'));
  const cutEarly = raw.some((v) => v.trim().length > MAX_DUMP_LENGTH);
  return cutEarly || text.length > MAX_DUMP_LENGTH
    ? { text: cut(text), truncated: true }
    : { text };
}

/**
 * The address without the capture flag, so a reload is an ordinary launch. Also drops title, text
 * and url: an install from before shares were posted still puts them there for a while.
 */
export function withoutCaptureParams(href: string): string {
  const url = new URL(href);
  for (const name of [CAPTURE_FLAG, ...SHARE_PARAMS]) url.searchParams.delete(name);
  return (
    url.pathname + (url.searchParams.size > 0 ? `?${url.searchParams.toString()}` : '') + url.hash
  );
}

function joinCaptured(existing: string, shared: string): string {
  const base = existing.trimEnd();
  return base ? `${base}\n\n${shared}` : shared;
}

/** Adds shared text below what is in the box, within the dump length; never the same text twice. */
export function appendCaptured(existing: string, shared: string): string {
  if (existing.includes(shared)) return existing;
  return cut(joinCaptured(existing, shared));
}

/** Whether all of the shared text fits below what is already in the box. */
export function capturedFits(existing: string, shared: string): boolean {
  if (existing.includes(shared)) return true;
  return joinCaptured(existing, shared).length <= MAX_DUMP_LENGTH;
}
