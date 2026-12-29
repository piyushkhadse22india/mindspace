import { useLiveQuery } from 'dexie-react-hooks';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { getCompanionName } from '../data/settings';
import {
  cancelTouch,
  letGo,
  moveOver,
  nextChangeAt,
  pressDown,
  tapLanded,
  tapOnce,
  UNTOUCHED,
  viewAt,
  type TouchPose,
  type TouchState,
} from '../domain/companionTouch';
import type { Wears } from '../domain/companionPlay';
import { tap } from '../lib/haptics';
import { Companion, type CompanionMood } from './Companion';
import {
  resetCompanionTouchForTests,
  useCompanionTouch,
  useCompanionWears,
} from './useCompanionTouch';

export interface TouchCompanionProps {
  mood?: CompanionMood;
  /** Rendered width in px; at least 44 px is always touchable. */
  size?: number;
  halo?: boolean;
  className?: string;
  /** Press and hold to breathe together (Saved, History's empty state). */
  hold?: boolean;
  /** The person is writing: it looks down at the words (Unload). */
  listening?: boolean;
  /** The id of words about it that are on screen (HoldHint). */
  describedBy?: string;
  /** Someone is playing with it: the screen may offer to play for a while (R28). */
  onTouched?: () => void;
}

/** Shown under the companion where it can be held. */
export function HoldHint({ id }: { id: string }) {
  const touchable = useCompanionTouch();
  return touchable ? (
    <p id={id} className="fine">
      Rest a finger on me to breathe together.
    </p>
  ) : null;
}

/** Longer than a tap's 8 ms, so each in-breath can be felt with the eyes closed. */
const BREATH_VIBRATION_MS = 14;
/** A finger may land a little off the pebble's edge and still mean the pebble. */
const SLIP_PX = 12;
/** The browser's own click follows a pointer or key within this time. */
const CLICK_FOLLOWS_MS = 700;

// Announced once while Mindspace is open: pleasant the first time, noise after that.
let announced = false;
// The offer to play is news of its own, even when it has smiled before.
let announcedPlay = false;

/** Test helper: forgets what this visit has already said and read. */
export function resetTouchCompanionForTests(): void {
  announced = false;
  announcedPlay = false;
  resetCompanionTouchForTests();
}

/**
 * The companion where it can be touched (ADR 0014): a real button around the hidden drawing.
 * Switched off in Settings, it is a still drawing outside the tab order.
 * Never use it on Help now, the safety check, the close after a crisis or the lock screen.
 */
export function TouchCompanion({
  hold = false,
  listening = false,
  className,
  describedBy,
  onTouched,
  ...drawing
}: TouchCompanionProps) {
  const touchable = useCompanionTouch();
  const wears = useCompanionWears();
  if (!touchable)
    return <Companion {...drawing} wears={wears} {...(className ? { className } : {})} />;
  return (
    <Pebble
      {...drawing}
      wears={wears}
      onTouched={onTouched}
      hold={hold}
      listening={listening}
      className={className ?? ''}
      describedBy={describedBy}
    />
  );
}

type PebbleProps = Pick<TouchCompanionProps, 'mood' | 'size' | 'halo'> & {
  hold: boolean;
  listening: boolean;
  className: string;
  describedBy: string | undefined;
  wears: Wears;
  onTouched: (() => void) | undefined;
};

function Pebble({ hold, listening, className, describedBy, onTouched, ...drawing }: PebbleProps) {
  const name = useLiveQuery(() => getCompanionName().catch(() => null), []) ?? null;
  const [view, setView] = useState(() => viewAt(UNTOUCHED, 0));
  const [said, setSaid] = useState('');
  const touch = useRef(UNTOUCHED);
  const pose = useRef<TouchPose>('rest');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  const finger = useRef<{ id: number; x: number; y: number } | null>(null);
  const clickDue = useRef(0);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  // A finger resting for a minute drifts. Once the breathing has begun, that must not turn into a
  // scroll and end it. React listens for touchmove passively, which can't be prevented.
  useEffect(() => {
    const el = button.current;
    if (!hold || !el) return;
    const stay = (e: TouchEvent) => {
      if (pose.current.startsWith('breathe') && e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchmove', stay, { passive: false });
    return () => {
      el.removeEventListener('touchmove', stay);
    };
  }, [hold]);

  /** Shows the state, and comes back by itself when the state says the view will change. */
  function show(next: TouchState, now: number) {
    if (tapLanded(touch.current, next)) {
      // Settled, it stays quiet: tapping on is never rewarded.
      if (next.reaction?.kind !== 'settle') tap();
      if (!announced || (onTouched && !announcedPlay)) {
        announced = true;
        announcedPlay ||= onTouched !== undefined;
        const smiles = `${name ?? 'Your companion'} smiles.`;
        setSaid(onTouched ? `${smiles} You can play together.` : smiles);
      }
      onTouched?.();
    }
    touch.current = next;
    const seen = viewAt(next, now, hold);
    if (seen.pose === 'breathe-in' && pose.current !== 'breathe-in') tap(BREATH_VIBRATION_MS);
    pose.current = seen.pose;
    setView(seen);
    clearTimeout(timer.current);
    const at = nextChangeAt(next, now, hold);
    if (at !== null) {
      timer.current = setTimeout(
        () => {
          show(touch.current, at);
        },
        Math.max(0, at - performance.now()),
      );
    }
  }

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    clickDue.current = 0;
    try {
      // Keeps a stroke going when the finger leaves the pebble.
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; the touch still counts.
    }
    show(pressDown(touch.current, performance.now()), performance.now());
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const from = finger.current;
    if (from?.id !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const toward = box.width > 0 ? (e.clientX - box.left - box.width / 2) / (box.width / 2) : 0;
    const now = performance.now();
    const next = moveOver(
      touch.current,
      { dx: e.clientX - from.x, dy: e.clientY - from.y, toward },
      now,
      hold,
    );
    if (next !== touch.current) show(next, now);
  };

  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (finger.current?.id !== e.pointerId) return;
    finger.current = null;
    const now = performance.now();
    clickDue.current = now + CLICK_FOLLOWS_MS;
    const box = e.currentTarget.getBoundingClientRect();
    const onIt =
      e.clientX >= box.left - SLIP_PX &&
      e.clientX <= box.right + SLIP_PX &&
      e.clientY >= box.top - SLIP_PX &&
      e.clientY <= box.bottom + SLIP_PX;
    // Sliding off a button before letting go takes the press back (WCAG 2.5.2); a stroke may end
    // anywhere.
    const keep = onIt || touch.current.press?.stroking === true;
    show(keep ? letGo(touch.current, now, hold) : cancelTouch(touch.current), now);
  };

  const cancel = () => {
    if (!touch.current.press) return;
    finger.current = null;
    show(cancelTouch(touch.current), performance.now());
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    clickDue.current = 0;
    // Holding Enter would click it over and over.
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
    if (e.key === ' ' && !e.repeat) {
      show(pressDown(touch.current, performance.now()), performance.now());
    }
  };

  const onKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' || !touch.current.press) return;
    const now = performance.now();
    clickDue.current = now + CLICK_FOLLOWS_MS;
    show(letGo(touch.current, now, hold), now);
  };

  // Enter, and screen readers that only send a click. The click that follows a pointer or Space
  // has been answered already.
  const onClick = () => {
    const now = performance.now();
    const answered = now < clickDue.current;
    clickDue.current = 0;
    if (!answered) show(tapOnce(touch.current, now), now);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={['companion-touch', className].filter(Boolean).join(' ')}
        aria-label={`Say hello to ${name ?? 'your companion'}`}
        aria-describedby={describedBy}
        data-pose={view.pose}
        data-glow={view.glow}
        data-settled={view.settled || undefined}
        style={{ '--companion-lean': view.lean.toFixed(1) } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={cancel}
        // Focus, and with it the phone's keyboard, stays in the text box being written in.
        onMouseDown={(e: MouseEvent) => {
          e.preventDefault();
        }}
        onContextMenu={(e: MouseEvent) => {
          if (touch.current.press) e.preventDefault();
        }}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={cancel}
        onClick={onClick}
      >
        <Companion
          {...drawing}
          animated
          face={view.face}
          lookingDown={listening && view.pose === 'rest' && view.face === 'rest'}
        />
      </button>
      <span className="visually-hidden" aria-live="polite">
        {said}
      </span>
    </>
  );
}
