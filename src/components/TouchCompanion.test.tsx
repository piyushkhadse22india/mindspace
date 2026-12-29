import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteEverything } from '../data/history';
import {
  clearCompanionName,
  getCompanionTouch,
  setCompanionName,
  setCompanionTouch,
} from '../data/settings';
import { resetHapticsForTests, setHapticsPreference } from '../lib/haptics';
import { resetTouchCompanionForTests, TouchCompanion } from './TouchCompanion';

const hello = () => screen.getByRole('button', { name: 'Say hello to your companion' });
const face = () => document.querySelector('.companion')?.getAttribute('data-face');
const finger = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };

let vibrate = vi.fn();
beforeEach(() => {
  resetTouchCompanionForTests();
  vibrate = vi.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
});
afterEach(() => {
  resetHapticsForTests();
  Reflect.deleteProperty(navigator, 'vibrate');
});

describe('TouchCompanion', () => {
  it('is a real button around a hidden drawing, named after the companion', async () => {
    render(<TouchCompanion mood="calm" />);
    expect(hello()).toHaveAttribute('type', 'button');
    expect(hello().querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await setCompanionName('Pebble');
    expect(await screen.findByRole('button', { name: 'Say hello to Pebble' })).toBeInTheDocument();
    await clearCompanionName();
    await waitFor(hello);
  });

  it('answers a pointer tap once, not again for the click that follows', async () => {
    await setHapticsPreference(true);
    const user = userEvent.setup();
    render(<TouchCompanion />);
    await user.click(hello());
    expect(face()).toBe('smile');
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith(8);
    // It comes to rest by itself.
    await waitFor(() => {
      expect(hello()).toHaveAttribute('data-pose', 'rest');
    });
    expect(face()).toBe('rest');
  });

  it('answers Enter, Space and a bare click from a screen reader, once each', async () => {
    await setHapticsPreference(true);
    const user = userEvent.setup();
    render(<TouchCompanion />);
    await user.tab();
    expect(hello()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(face()).toBe('smile');
    await user.keyboard(' ');
    expect(vibrate).toHaveBeenCalledTimes(2);
    expect(face()).toBe('closed'); // The slow blink comes second.
    fireEvent.click(hello());
    expect(vibrate).toHaveBeenCalledTimes(3);
  });

  it('is not clicked over and over by holding Enter', () => {
    render(<TouchCompanion />);
    expect(fireEvent.keyDown(hello(), { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(hello(), { key: 'Enter' })).toBe(true);
  });

  it('leaves focus, and so the keyboard, in the box being written in', async () => {
    const user = userEvent.setup();
    render(
      <>
        <textarea aria-label="Words" />
        <TouchCompanion />
      </>,
    );
    const box = screen.getByRole('textbox');
    await user.type(box, 'Rent');
    await user.click(hello());
    expect(face()).toBe('smile');
    expect(box).toHaveFocus();
    await user.keyboard(' is due');
    expect(box).toHaveValue('Rent is due');
  });

  it('closes its eyes and leans into a sideways stroke, then opens them', async () => {
    await setHapticsPreference(true);
    render(<TouchCompanion />);
    fireEvent.pointerDown(hello(), { ...finger, clientX: 10, clientY: 10 });
    expect(hello()).toHaveAttribute('data-pose', 'press');
    fireEvent.pointerMove(hello(), { ...finger, clientX: 40, clientY: 12 });
    expect(hello()).toHaveAttribute('data-pose', 'stroke');
    expect(hello()).toHaveAttribute('data-glow', 'warm');
    expect(face()).toBe('closed');
    fireEvent.pointerUp(hello(), { ...finger, clientX: 40, clientY: 12 });
    fireEvent.click(hello());
    // Neither the stroke nor the click after it counts as a tap.
    expect(vibrate).not.toHaveBeenCalled();
    expect(face()).toBe('closed');
    await waitFor(() => {
      expect(face()).toBe('rest');
    });
  });

  it('lets the page scroll: a cancelled touch leaves no trace', () => {
    render(<TouchCompanion />);
    fireEvent.pointerDown(hello(), { ...finger, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(hello(), { ...finger, clientX: 12, clientY: 60 });
    fireEvent.pointerCancel(hello(), finger);
    expect(hello()).toHaveAttribute('data-pose', 'rest');
    expect(face()).toBe('rest');
  });

  it('takes a press back when the finger slides off before letting go', async () => {
    await setHapticsPreference(true);
    render(<TouchCompanion />);
    fireEvent.pointerDown(hello(), { ...finger, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(hello(), { ...finger, clientX: 0, clientY: 300 });
    expect(vibrate).not.toHaveBeenCalled();
    expect(hello()).toHaveAttribute('data-pose', 'rest');
  });

  it('ignores the right button and other fingers, and keeps the long-press menu away', () => {
    render(<TouchCompanion />);
    fireEvent.pointerDown(hello(), { ...finger, button: 2 });
    fireEvent.pointerDown(hello(), { ...finger, pointerId: 2, isPrimary: false });
    expect(hello()).toHaveAttribute('data-pose', 'rest');
    expect(fireEvent.contextMenu(hello())).toBe(true);
    fireEvent.pointerDown(hello(), finger);
    expect(fireEvent.contextMenu(hello())).toBe(false);
  });

  it('breathes while held where holding is offered, by finger or by Space', async () => {
    await setHapticsPreference(true);
    render(<TouchCompanion hold />);
    fireEvent.pointerDown(hello(), finger);
    // A finger that moves early may still be scrolling; one that drifts while breathing is not.
    expect(fireEvent.touchMove(hello())).toBe(true);
    await waitFor(
      () => {
        expect(hello()).toHaveAttribute('data-pose', 'breathe-in');
      },
      { timeout: 4_000 },
    );
    expect(fireEvent.touchMove(hello())).toBe(false);
    expect(face()).toBe('closed');
    // The in-breath can be felt; letting go is not a tap.
    expect(vibrate.mock.calls).toEqual([[14]]);
    fireEvent.pointerUp(hello(), finger);
    fireEvent.click(hello());
    expect(hello()).toHaveAttribute('data-pose', 'rest');
    expect(vibrate).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(hello(), { key: ' ' });
    await waitFor(
      () => {
        expect(hello()).toHaveAttribute('data-pose', 'breathe-in');
      },
      { timeout: 4_000 },
    );
    // Moving on by keyboard lets go too.
    fireEvent.blur(hello());
    expect(hello()).toHaveAttribute('data-pose', 'rest');
  });

  it('settles after eight quick taps, and stops vibrating', async () => {
    await setHapticsPreference(true);
    render(<TouchCompanion />);
    for (let i = 0; i < 10; i++) fireEvent.click(hello());
    expect(hello()).toHaveAttribute('data-settled', 'true');
    expect(face()).toBe('closed');
    expect(vibrate).toHaveBeenCalledTimes(7);
  });

  it('widens the smile of a sleepy or calm face and keeps its eyes closed', () => {
    render(<TouchCompanion mood="sleepy" />);
    const mouth = () => document.querySelector('.companion-mouth')?.getAttribute('d');
    const before = mouth();
    fireEvent.click(hello());
    expect(face()).toBe('smile');
    expect(mouth()).not.toBe(before);
    expect(document.querySelector('.companion-eye')).toBeNull();
    expect(document.querySelector('.companion-eyes.smiling')).toBeNull();
  });

  it('looks down while someone is writing, unless it is being touched', () => {
    const { rerender } = render(<TouchCompanion />);
    const look = () => document.querySelector('.companion')?.getAttribute('data-look');
    expect(look()).toBeNull();
    rerender(<TouchCompanion listening />);
    expect(look()).toBe('down');
    fireEvent.click(hello());
    expect(look()).toBeNull();
  });

  it('announces one short line, once per visit, from a region that was already there', async () => {
    await setCompanionName('Pebble');
    const { unmount } = render(<TouchCompanion />);
    const button = await screen.findByRole('button', { name: 'Say hello to Pebble' });
    const region = document.querySelector('[aria-live="polite"]');
    expect(region).toBeEmptyDOMElement();
    fireEvent.click(button);
    expect(document.querySelector('[aria-live="polite"]')).toBe(region);
    expect(region).toHaveTextContent(/^Pebble smiles\.$/);
    unmount();

    render(<TouchCompanion />);
    fireEvent.click(await screen.findByRole('button', { name: /Say hello/ }));
    expect(document.querySelector('[aria-live="polite"]')).toBeEmptyDOMElement();
  });
});

describe('the "Touch the companion" switch', () => {
  it('leaves a still drawing outside the tab order when off, and comes back at once', async () => {
    expect(await getCompanionTouch()).toBe(true);
    await setCompanionTouch(false);
    const user = userEvent.setup();
    const { container } = render(<TouchCompanion mood="happy" size={72} className="here" />);
    await waitFor(() => {
      expect(screen.queryByRole('button')).toBeNull();
    });
    const drawing = container.querySelector('svg');
    expect(drawing).toHaveClass('companion', 'here');
    expect(drawing).not.toHaveClass('animated');
    expect(drawing).toHaveAttribute('width', '72');
    await user.tab();
    expect(document.body).toHaveFocus();

    await act(() => setCompanionTouch(true));
    await waitFor(hello);
  });

  it('is on again after everything is deleted', async () => {
    await setCompanionTouch(false);
    render(<TouchCompanion />);
    await waitFor(() => {
      expect(screen.queryByRole('button')).toBeNull();
    });
    await act(() => deleteEverything());
    await waitFor(hello);
    expect(await getCompanionTouch()).toBe(true);
  });
});

describe('reduced motion', () => {
  it('moves the body only inside the no-preference block; face and glow stay outside it', () => {
    const css = readFileSync('src/styles/companion.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const start = css.indexOf('@media (prefers-reduced-motion: no-preference)');
    const end = css.indexOf('@keyframes companion-spring');
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const always = css.slice(0, start);
    const moving = css.slice(start, end);
    expect(moving).toMatch(/companion-squash/);
    for (const [, selector, body] of always.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const part = selector?.trim().split(/\s+/).at(-1) ?? '';
      if (/companion-(squash|act)/.test(part)) expect(body, selector).not.toMatch(/transform:/);
    }
    expect(always).toMatch(/data-face='smile'/);
    expect(always).toMatch(/data-glow='lift'/);
  });
});
