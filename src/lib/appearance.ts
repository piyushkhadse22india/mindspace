import { useSyncExternalStore } from 'react';

/**
 * Light or dark (PRD R27). Dark is the default; night hours are dark whatever is chosen, on every
 * screen, so nothing bright ever opens at 2 am (H-17, App.tsx).
 *
 * Kept in localStorage alone, not in the database: it must be known before the first paint, and the
 * database only answers after it. It says nothing about the person. Delete everything clears it.
 */
export type Appearance = 'dark' | 'light' | 'device';

export const APPEARANCE_KEY = 'mindspace.appearance';
/** --bg of each theme in global.css, for the status bar around the page. */
export const THEME_COLOR = { dark: '#0f2233', light: '#e8eff5' } as const;

const DEVICE_IS_LIGHT = '(prefers-color-scheme: light)';

const isAppearance = (value: unknown): value is Appearance =>
  value === 'dark' || value === 'light' || value === 'device';

function read(): Appearance {
  try {
    const value = localStorage.getItem(APPEARANCE_KEY);
    return isAppearance(value) ? value : 'dark';
  } catch {
    return 'dark';
  }
}

// Held here too, so a choice still works for this visit where storage is blocked.
let chosen = read();
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

export function getAppearance(): Appearance {
  return chosen;
}

export function setAppearance(next: Appearance): void {
  chosen = next;
  try {
    if (next === 'dark') localStorage.removeItem(APPEARANCE_KEY);
    else localStorage.setItem(APPEARANCE_KEY, next);
  } catch {
    // Not kept for next time, but it applies now.
  }
  changed();
}

const deviceQuery = () =>
  typeof matchMedia === 'function' ? matchMedia(DEVICE_IS_LIGHT) : undefined;

/** Whether the light theme is wanted right now, before night hours have their say. */
export function wantsLight(): boolean {
  return chosen === 'light' || (chosen === 'device' && deviceQuery()?.matches === true);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changed it, or erased everything (key null).
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== APPEARANCE_KEY) return;
    chosen = read();
    changed();
  };
  const device = deviceQuery();
  window.addEventListener('storage', onStorage);
  device?.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    device?.removeEventListener('change', listener);
  };
}

export const useAppearance = (): Appearance => useSyncExternalStore(subscribe, getAppearance);
export const useWantsLight = (): boolean => useSyncExternalStore(subscribe, wantsLight);

/** Puts the theme on the page and on the browser's own bar around it. */
export function showLight(light: boolean): void {
  document.documentElement.classList.toggle('light', light);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', light ? THEME_COLOR.light : THEME_COLOR.dark);
}
