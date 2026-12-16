import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { hapticsEnabled, resetHapticsForTests } from '../lib/haptics';
import { Button } from './Button';
import { Card } from './Card';
import { ChoiceGroup, defaultColumns } from './ChoiceGroup';
import { Companion, type CompanionMood } from './Companion';
import { GlowBackdrop } from './GlowBackdrop';
import { HapticsSetting } from './HapticsSetting';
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
    const { container } = render(<GlowBackdrop tone="lilac" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('svg')).toHaveClass('glow-backdrop', 'lilac');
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
  it('announces its label and clamps the value', () => {
    render(<ProgressBar value={5} max={3} label="Thought 3 of 3" />);
    const bar = screen.getByRole('progressbar', { name: 'Thought 3 of 3' });
    expect(bar).toHaveAttribute('aria-valuenow', '3');
    expect(bar).toHaveAttribute('aria-valuemax', '3');
    expect(bar.firstElementChild).toHaveStyle({ width: '100%' });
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

describe('Haptics (opt-in)', () => {
  it('is off by default, and the setting turns it on and is remembered', async () => {
    const vibrate = vi.fn();
    setVibrate(vibrate);
    const user = userEvent.setup();
    render(<HapticsSetting />);
    const box = await screen.findByRole('checkbox', { name: /tiny tap/ });
    await waitFor(() => {
      expect(box).toBeEnabled();
    });
    expect(box).not.toBeChecked();
    expect(hapticsEnabled()).toBe(false);

    await user.click(box);
    await waitFor(async () => {
      expect((await db.settings.get('haptics'))?.value).toBe(true);
    });
    expect(hapticsEnabled()).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(8);
  });
});
