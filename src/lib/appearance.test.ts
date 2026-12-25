import { readFileSync } from 'node:fs';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  APPEARANCE_KEY,
  getAppearance,
  setAppearance,
  showLight,
  THEME_COLOR,
  useWantsLight,
  wantsLight,
} from './appearance';

/** The device's own setting, which can change while the page is open. */
function device(light: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: light,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  vi.stubGlobal('matchMedia', () => query);
  return (next: boolean) => {
    query.matches = next;
    for (const l of listeners) l();
  };
}

afterEach(() => {
  setAppearance('dark');
  showLight(false);
  vi.unstubAllGlobals();
});

describe('light or dark (PRD R27)', () => {
  it('is dark until something else is chosen, whatever the device says', () => {
    device(true);
    expect(getAppearance()).toBe('dark');
    expect(wantsLight()).toBe(false);
    setAppearance('light');
    expect(wantsLight()).toBe(true);
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('light');
    setAppearance('dark');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBeNull();
  });

  it('follows the device while asked to', () => {
    const change = device(false);
    setAppearance('device');
    const { result } = renderHook(useWantsLight);
    expect(result.current).toBe(false);
    act(() => {
      change(true);
    });
    expect(result.current).toBe(true);
  });

  it('follows a change, or an erase, in another tab', () => {
    const { result } = renderHook(useWantsLight);
    localStorage.setItem(APPEARANCE_KEY, 'light');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: APPEARANCE_KEY }));
    });
    expect(result.current).toBe(true);
    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(result.current).toBe(false);
  });

  it('still applies for this visit where storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setAppearance('light');
    expect(wantsLight()).toBe(true);
  });

  it('colours the browser’s own bar like the page', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    expect(css).toContain(`--bg: ${THEME_COLOR.dark};`);
    expect(css).toContain(`--bg: ${THEME_COLOR.light};`);
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
    showLight(true);
    expect(document.documentElement).toHaveClass('light');
    expect(meta).toHaveAttribute('content', THEME_COLOR.light);
    meta.remove();
  });
});
