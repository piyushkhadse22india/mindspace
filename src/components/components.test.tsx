import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetLockState } from '../data/appLock';
import { db } from '../data/db';
import { deleteEverything } from '../data/history';
import { getCompanionTouch } from '../data/settings';
import type { Outcome } from '../domain/routing';
import { hapticsEnabled, resetHapticsForTests } from '../lib/haptics';
import { useWayOutLight } from '../lib/wayOutLight';
import { Button } from './Button';
import { Card } from './Card';
import { ChoiceGroup, defaultColumns } from './ChoiceGroup';
import { AppHeader } from './AppHeader';
import { ComfortSettings } from './ComfortSettings';
import { Companion, MOUTHS, TOUCHED_MOUTHS, type CompanionMood } from './Companion';
import { describedByError, FieldError } from './FieldError';
import { GlowBackdrop } from './GlowBackdrop';
import { ProgressBar } from './ProgressBar';
import { SpeechBubble } from './SpeechBubble';

afterEach(() => {
  resetHapticsForTests();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'vibrate');
});
/** Replaces navigator.vibrate for one test (restored in afterEach). */
function setVibrate(value: unknown) {
  Object.defineProperty(navigator, 'vibrate', { value, configurable: true, writable: true });
}

describe('Companion', () => {
  it.each(['idle', 'happy', 'curious', 'calm', 'sleepy'] as CompanionMood[])(
    'draws the %s mood, hidden from assistive technology',
    (mood) => {
      const { container } = render(<Companion mood={mood} />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('data-mood', mood);
      const eyes = container.querySelectorAll('.companion-eye').length;
      expect(eyes).toBe(mood === 'calm' || mood === 'sleepy' ? 0 : 2);
    },
  );

  it('animates only when asked, and sizes from the width', () => {
    const { container, rerender } = render(<Companion size={48} />);
    expect(container.querySelector('svg')).not.toHaveClass('animated');
    expect(container.querySelector('svg')).toHaveAttribute('height', '46');
    rerender(<Companion animated halo={false} />);
    expect(container.querySelector('svg')).toHaveClass('animated');
    expect(container.querySelector('.companion-halo')).toBeNull();
  });
});

describe('simple components', () => {
  it('renders bubble and card content as plain text', () => {
    render(
      <>
        <SpeechBubble>Hey there</SpeechBubble>
        <Card className="x">Inside</Card>
      </>,
    );
    expect(screen.getByText('Hey there')).toHaveClass('bubble');
    expect(screen.getByText('Inside')).toHaveClass('d-card', 'x');
  });

  it('keeps the glow decorative', () => {
    const { container } = render(<GlowBackdrop tone="release" />);
    expect(container.querySelector('.glow-backdrop')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.glow-light.lit')).toHaveAttribute('data-light', 'release');
  });

  it('lights the way out that is open, and goes back to amber after it', () => {
    function Step({ outcome }: { outcome: Outcome | null }) {
      useWayOutLight(outcome);
      return null;
    }
    const lit = () => document.querySelector('.glow-light.lit')?.getAttribute('data-light');
    render(<GlowBackdrop />);
    expect(lit()).toBe('amber');
    const step = render(<Step outcome="plan" />);
    expect(lit()).toBe('plan');
    step.rerender(<Step outcome="soothe" />);
    expect(lit()).toBe('soothe');
    // Every light stays on the page, so one can fade into the next.
    expect(document.querySelectorAll('.glow-light')).toHaveLength(5);
    step.unmount();
    expect(lit()).toBe('amber');
  });

  it('maps Button variants onto the shared classes and defaults to type=button', () => {
    render(
      <>
        <Button variant="primary">Go</Button>
        <Button variant="accent" size="small">
          Amber
        </Button>
        <Button>Quiet</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('class', 'btn primary');
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Amber' })).toHaveAttribute(
      'class',
      'btn accent small',
    );
    expect(screen.getByRole('button', { name: 'Quiet' })).toHaveAttribute('class', 'btn');
  });
});

describe('ProgressBar', () => {
  it.each([
    [0, 4, '6%'],
    [3, 4, '75%'],
    [5, 3, '100%'],
    [0, 0, '6%'],
  ])('%i of %i done fills %s, for the eye only (UX-26, A11Y-17)', (done, total, width) => {
    const { container } = render(<ProgressBar done={done} total={total} />);
    const bar = container.firstElementChild;
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar?.firstElementChild).toHaveStyle({ width });
  });
});

describe('ChoiceGroup tiles', () => {
  it('lays tiles out by count', () => {
    expect([1, 2, 3, 4, 5, 12].map(defaultColumns)).toEqual([1, 2, 3, 2, 3, 3]);
  });

  it('stays a native radio group and taps only when haptics are on', async () => {
    const vibrate = vi.fn();
    setVibrate(vibrate);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ChoiceGroup
        legend="Can you do anything about it?"
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
        value={null}
        onChange={onChange}
      />,
    );
    expect(
      screen.getByRole('group', { name: 'Can you do anything about it?' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    expect(onChange).toHaveBeenCalledWith('yes');
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('Comfort settings', () => {
  it('keeps vibration off by default, and remembers when it is turned on', async () => {
    const vibrate = vi.fn();
    setVibrate(vibrate);
    const user = userEvent.setup();
    render(<ComfortSettings />);
    const box = screen.getByRole('checkbox', { name: 'Gentle vibration' });
    expect(box).toHaveAccessibleDescription(/^A tiny tap when you choose an answer/);
    await waitFor(() => {
      expect(box).toBeEnabled();
    });
    expect(box).not.toBeChecked();
    expect(hapticsEnabled()).toBe(false);

    await user.click(box);
    expect(box).toBeChecked();
    await waitFor(async () => {
      expect((await db.settings.get('haptics'))?.value).toBe(true);
    });
    expect(hapticsEnabled()).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(8);
  });

  it('lets the companion be touched by default, and remembers when it is turned off', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ComfortSettings />);
    const box = () => screen.getByRole('checkbox', { name: 'Touch the companion' });
    await waitFor(() => {
      expect(box()).toBeEnabled();
    });
    expect(box()).toBeChecked();
    await user.click(box());
    expect(box()).not.toBeChecked();
    await waitFor(async () => {
      expect(await getCompanionTouch()).toBe(false);
    });
    unmount();
    render(<ComfortSettings />);
    await waitFor(() => {
      expect(box()).not.toBeChecked();
    });
  });

  it('goes back to the start for both, on screen and in memory, when everything is deleted', async () => {
    await db.settings.bulkPut([
      { key: 'haptics', value: true },
      { key: 'companionTouch', value: false },
    ]);
    render(<ComfortSettings />);
    const vibration = screen.getByRole('checkbox', { name: 'Gentle vibration' });
    const touch = screen.getByRole('checkbox', { name: 'Touch the companion' });
    await waitFor(() => {
      expect(vibration).toBeChecked();
    });
    expect(touch).not.toBeChecked();
    expect(hapticsEnabled()).toBe(true);

    await act(() => deleteEverything());
    await waitFor(() => {
      expect(vibration).not.toBeChecked();
    });
    expect(hapticsEnabled()).toBe(false);
    expect(touch).toBeChecked();
  });
});

describe('Companion moods (UX-13)', () => {
  it('never draws a flat or downturned mouth, so no mood reads as glum', () => {
    for (const [mood, d] of [...Object.entries(MOUTHS), ...Object.entries(TOUCHED_MOUTHS)]) {
      // A straight horizontal stroke ("h") is the glum, unimpressed line.
      expect(d, mood).not.toMatch(/h/i);
      // Each mouth's first curve bends downwards in SVG space (y grows down): a smile.
      const curve = /q\s*([-\d.]+)\s+([-\d.]+)/i.exec(d);
      expect(curve, mood).not.toBeNull();
      expect(Number(curve?.[2]), mood).toBeGreaterThan(0);
    }
  });

  it('draws curious as an open smile', () => {
    const { container } = render(<Companion mood="curious" />);
    const mouth = container.querySelector('.companion-mouth');
    expect(mouth).toHaveAttribute('fill', '#1a1420');
    expect(mouth?.getAttribute('d')).toMatch(/z$/);
  });
});

describe('AppHeader', () => {
  it('shows the glow by default, never on Help now, and not when plain (UX-3, UX-11)', () => {
    const { container, rerender } = render(<AppHeader route="flow" onNavigate={vi.fn()} />);
    expect(container.querySelector('.glow-backdrop')).not.toBeNull();
    rerender(<AppHeader route="flow" onNavigate={vi.fn()} plain />);
    expect(container.querySelector('.glow-backdrop')).toBeNull();
    rerender(<AppHeader route="help" onNavigate={vi.fn()} />);
    expect(container.querySelector('.glow-backdrop')).toBeNull();
    // Help now itself is never plain-ed away.
    rerender(<AppHeader route="flow" onNavigate={vi.fn()} plain />);
    expect(screen.getByRole('button', { name: 'Help now' })).toBeInTheDocument();
  });

  it('hides History while locked, keeping Help now (UX-9)', () => {
    resetLockState('locked');
    render(<AppHeader route="flow" onNavigate={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'History' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Help now' })).toBeInTheDocument();
    act(() => {
      resetLockState('unlocked');
    });
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
  });

  it('shows where you are on Settings (QA-17)', () => {
    resetLockState('disabled');
    const { rerender } = render(<AppHeader route="data" onNavigate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'History' })).toHaveAttribute('aria-current', 'true');
    rerender(<AppHeader route="history" onNavigate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'History' })).toHaveAttribute('aria-current', 'page');
    rerender(<AppHeader route="flow" onNavigate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'History' })).not.toHaveAttribute('aria-current');
  });
});

describe('FieldError', () => {
  it('keeps its live region mounted, and links the field only while there is an error', () => {
    const { rerender } = render(<FieldError id="e" message={null} />);
    const region = document.getElementById('e');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
    expect(describedByError('e', null)).toEqual({});
    rerender(<FieldError id="e" message="The passcodes don’t match." />);
    expect(document.getElementById('e')).toBe(region);
    expect(region).toHaveTextContent('The passcodes don’t match.');
    expect(describedByError('e', 'x')).toEqual({ 'aria-invalid': true, 'aria-describedby': 'e' });
  });

  it('puts the same error in anew on the next try, so it is announced again', () => {
    const { rerender } = render(<FieldError id="e" message="Too short." attempt={1} />);
    const first = screen.getByText('Too short.');
    rerender(<FieldError id="e" message="Too short." attempt={1} />);
    expect(screen.getByText('Too short.')).toBe(first);
    rerender(<FieldError id="e" message="Too short." attempt={2} />);
    expect(screen.getByText('Too short.')).not.toBe(first);
  });
});
