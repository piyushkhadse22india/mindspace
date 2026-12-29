import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTouchCompanionForTests } from '../../components/TouchCompanion';
import { deleteEverything } from '../../data/history';
import { db } from '../../data/db';
import { getCompanionWears, setCompanionName, setCompanionWears } from '../../data/settings';
import { BUBBLE_MS, MAX_BUBBLES } from '../../domain/companionPlay';
import { PlayScreen } from './PlayScreen';

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const drawing = () => document.querySelector('.play-pebble .companion');
const face = () => drawing()?.getAttribute('data-face');
const bubbles = () => document.querySelectorAll('.play-bubble');
const finger = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
const show = (night = false) => {
  const onDone = vi.fn();
  render(<PlayScreen night={night} onDone={onDone} />);
  return onDone;
};

beforeEach(resetTouchCompanionForTests);
afterEach(() => {
  vi.useRealTimers();
});

describe('playing with the companion (R28)', () => {
  it('is named after it, and "Done" leaves', async () => {
    await setCompanionName('Pebble');
    const onDone = show();
    expect(await screen.findByRole('heading', { name: 'Play with Pebble' })).toHaveFocus();
    expect(button('Tickle Pebble')).toHaveClass('play-pebble');
    await userEvent.setup().click(button('Done'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('answers each button, in words too, and the same thing twice', async () => {
    show();
    const user = userEvent.setup();
    const status = screen.getByRole('status');
    await user.click(button('Pat'));
    expect(face()).toBe('closed');
    expect(status).toHaveTextContent('Your companion leans into your hand.');
    await user.click(button('Tickle'));
    expect(face()).toBe('smile');
    const before = status.textContent;
    await user.click(button('Tickle'));
    expect(status).toHaveTextContent('Your companion giggles.');
    expect(status.textContent).not.toBe(before);
    await user.click(button('Stretch'));
    expect(status).toHaveTextContent('springs back');
  });

  it('stretches with a pull, and answers a poke where it lands', () => {
    show();
    const pebble = button('Tickle your companion');
    pebble.getBoundingClientRect = () => new DOMRect(0, 0, 96, 92);
    fireEvent.pointerDown(pebble, { ...finger, clientX: 49, clientY: 50 });
    fireEvent.pointerMove(pebble, { ...finger, clientX: 49, clientY: -60 });
    expect(Number(pebble.style.getPropertyValue('--tall'))).toBeGreaterThan(1.3);
    expect(drawing()).toHaveAttribute('data-mood', 'curious');
    fireEvent.pointerUp(pebble, { ...finger, clientX: 49, clientY: -60 });
    expect(face()).toBe('smile');

    // A poke on the head is a pat; the click that follows it isn't a second answer.
    fireEvent.pointerDown(pebble, { ...finger, clientX: 49, clientY: 12 });
    fireEvent.pointerUp(pebble, { ...finger, clientX: 49, clientY: 12 });
    expect(face()).toBe('closed');
    fireEvent.click(pebble);
    expect(face()).toBe('closed');
    expect(screen.getByRole('status')).toHaveTextContent('leans into your hand');
  });

  it('listens to one pointer at a time, so it never stays stretched', () => {
    show();
    const pebble = button('Tickle your companion');
    const other = { ...finger, pointerId: 2, pointerType: 'mouse' };
    fireEvent.pointerDown(pebble, { ...finger, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(pebble, { ...finger, clientX: 0, clientY: -80 });
    fireEvent.pointerDown(pebble, { ...other, clientX: 0, clientY: 0 });
    fireEvent.pointerCancel(pebble, other);
    expect(drawing()).toHaveAttribute('data-mood', 'curious');
    fireEvent.pointerUp(pebble, { ...finger, clientX: 0, clientY: -80 });
    expect(face()).toBe('smile');
  });

  it('lets go when the page takes the touch away', () => {
    show();
    const pebble = button('Tickle your companion');
    fireEvent.pointerDown(pebble, { ...finger, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(pebble, { ...finger, clientX: 0, clientY: -80 });
    fireEvent.pointerCancel(pebble, finger);
    expect(drawing()).toHaveAttribute('data-mood', 'idle');
  });

  it('blows bubbles that pop, that leave by themselves, and that never fill the screen', () => {
    vi.useFakeTimers();
    show();
    fireEvent.click(button('Bubbles'));
    expect(bubbles()).toHaveLength(4);
    const [first] = bubbles();
    if (!first) throw new Error('no bubble');
    fireEvent.pointerDown(first);
    expect(first).toHaveAttribute('data-popped');
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(bubbles()).toHaveLength(3);
    for (let i = 0; i < 9; i++) fireEvent.click(button('Bubbles'));
    expect(bubbles().length).toBeLessThanOrEqual(MAX_BUBBLES);
    act(() => {
      vi.advanceTimersByTime(BUBBLE_MS + 2_000);
    });
    expect(bubbles()).toHaveLength(0);
  });

  it('keeps what it wears, and nothing else about playing', async () => {
    show();
    const user = userEvent.setup();
    const before = await db.settings.count();
    await user.click(button('Pat'));
    await user.click(button('Bubbles'));
    expect(await db.settings.count()).toBe(before);
    expect(document.querySelector('.companion-worn')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Hat' }));
    await waitFor(() => {
      expect(document.querySelector('.companion-worn')).not.toBeNull();
    });
    expect(await getCompanionWears()).toBe('hat');
    await act(() => deleteEverything());
    expect(await getCompanionWears()).toBe('none');
  });

  it('says so when what it wears can’t be saved, and puts it back', async () => {
    show();
    const put = vi.spyOn(db.settings, 'put').mockRejectedValue(new Error('full'));
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Hat' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save that.');
    expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
    put.mockRestore();
  });

  it('ignores something it doesn’t own, and is sleepy at night', async () => {
    await setCompanionWears('scarf');
    await db.settings.put({ key: 'companionWears', value: 'crown' });
    expect(await getCompanionWears()).toBe('none');
    show(true);
    expect(screen.getByText('It’s late, so I’m a little sleepy.')).toBeInTheDocument();
    expect(drawing()).toHaveAttribute('data-mood', 'sleepy');
  });
});
