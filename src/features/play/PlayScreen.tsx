import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { Companion, type CompanionMood } from '../../components/Companion';
import { useCompanionWears } from '../../components/useCompanionTouch';
import { getCompanionName, setCompanionWears } from '../../data/settings';
import {
  ANSWER_MS,
  ANSWERS,
  blow,
  BUBBLE_MS,
  gone,
  pop,
  POP_MS,
  pullFrom,
  PULL_FROM_PX,
  spotAt,
  type Answer,
  type Bubble,
  type Wears,
} from '../../domain/companionPlay';
import type { TouchFace, TouchGlow } from '../../domain/companionTouch';
import { tap } from '../../lib/haptics';
import { useScreenStart } from '../../lib/useScreenStart';
import { usePlayPebble } from './usePlayPebble';
import './play.css';

interface Props {
  /** Night hours: it is sleepy, and says so. */
  night: boolean;
  onDone: () => void;
}

interface Look {
  mood: CompanionMood;
  face: TouchFace;
  glow: TouchGlow;
}

const RESTING: Look = { mood: 'idle', face: 'rest', glow: 'rest' };
const PULLED: Look = { mood: 'curious', face: 'rest', glow: 'lift' };
const PLEASED: Look = { mood: 'happy', face: 'smile', glow: 'lift' };
const PATTED: Look = { mood: 'happy', face: 'closed', glow: 'warm' };

const SPRING_MS = 1000;
const WATCH_BUBBLES_MS = 1800;
/** The browser's own click follows a pointer within this time. */
const CLICK_FOLLOWS_MS = 700;

const SAID: Record<Answer | 'stretch' | 'bubbles', (name: string) => string> = {
  pat: (n) => `${n} leans into your hand.`,
  boop: (n) => `${n} smiles.`,
  tickle: (n) => `${n} giggles.`,
  stretch: (n) => `${n} stretches, and springs back.`,
  bubbles: () => 'Bubbles float up.',
};

const WEARS_OPTIONS: { value: Wears; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'leaf', label: 'Leaf' },
  { value: 'flower', label: 'Flower' },
  { value: 'scarf', label: 'Scarf' },
  { value: 'hat', label: 'Hat' },
];

function Toy({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  return (
    <button type="button" className="btn play-toy" onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={icon} />
      </svg>
      {label}
    </button>
  );
}

/**
 * A place to just play with the companion (R28, ADR 0016). Nothing to win, finish or keep up:
 * everything is there from the start, the same touch always gets the same answer, and only what it
 * wears is stored. Reached by touching the companion or from Settings; never from Help now, the
 * safety check or anything after them.
 */
export function PlayScreen({ night, onDone }: Props) {
  const headingRef = useScreenStart();
  const name = useLiveQuery(() => getCompanionName().catch(() => null), []) ?? null;
  const stored = useCompanionWears();
  // Shown at once; the save follows.
  const [picked, setPicked] = useState<Wears | null>(null);
  const wears = picked ?? stored;
  const called = name ?? 'Your companion';

  const pebble = useRef<HTMLButtonElement>(null);
  const { pullTo, letGo, stretch, answer, lookAt } = usePlayPebble(pebble);
  const [look, setLook] = useState(RESTING);
  const [bubbles, setBubbles] = useState<readonly Bubble[]>([]);
  const [said, setSaid] = useState('');
  const [saveError, setSaveError] = useState(false);
  const nextBubble = useRef(1);
  const finger = useRef<{ id: number; x: number; y: number; pulling: boolean } | null>(null);
  const clickDue = useRef(0);
  const calm = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const watching = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const leaving = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = leaving.current;
    return () => {
      clearTimeout(calm.current);
      clearTimeout(watching.current);
      for (const t of timers) clearTimeout(t);
    };
  }, []);

  /** A face for a moment; then it rests again. */
  const showFor = (next: Look, ms: number) => {
    setLook(next);
    clearTimeout(calm.current);
    calm.current = setTimeout(() => {
      setLook(RESTING);
    }, ms);
  };

  /** The same words twice are still two announcements. */
  const say = (words: string) => {
    setSaid((before) => (before === words ? `${words}\u00a0` : words));
  };

  const respond = (kind: Answer, side = 1) => {
    tap();
    showFor(kind === 'pat' ? PATTED : PLEASED, ANSWER_MS[kind]);
    answer(kind, side);
  };

  const later = (ms: number, then: () => void) => {
    const t = setTimeout(() => {
      leaving.current.delete(t);
      then();
    }, ms);
    leaving.current.add(t);
  };

  const blowBubbles = () => {
    const next = blow(bubbles, nextBubble.current);
    if (next === bubbles) return;
    const round = next.slice(bubbles.length);
    nextBubble.current += round.length;
    setBubbles(next);
    tap();
    showFor(PLEASED, 700);
    say(SAID.bubbles(called));
    const box = pebble.current?.getBoundingClientRect();
    if (box) lookAt({ x: box.left + box.width / 2, y: box.top - 200 });
    clearTimeout(watching.current);
    watching.current = setTimeout(() => {
      lookAt(null);
    }, WATCH_BUBBLES_MS);
    const slowest = Math.max(...round.map((b) => b.delay));
    later(BUBBLE_MS + slowest, () => {
      setBubbles((now) =>
        gone(
          now,
          round.map((b) => b.id),
        ),
      );
    });
  };

  const popBubble = (id: number) => {
    tap();
    setBubbles((now) => pop(now, id));
    showFor(PLEASED, 600);
    later(POP_MS, () => {
      setBubbles((now) => gone(now, [id]));
    });
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    // One at a time: a mouse holding it isn't replaced by a finger.
    if (!e.isPrimary || e.button !== 0 || finger.current) return;
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pulling: false };
    try {
      // Keeps the pull going when the finger leaves the pebble.
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; the touch still counts.
    }
  };

  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const from = finger.current;
    if (from?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    if (!from.pulling) {
      if (Math.hypot(dx, dy) < PULL_FROM_PX) return;
      from.pulling = true;
      clearTimeout(calm.current);
      setLook(PULLED);
    }
    pullTo(pullFrom(dx, dy));
  };

  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const from = finger.current;
    if (from?.id !== e.pointerId) return;
    finger.current = null;
    clickDue.current = e.timeStamp + CLICK_FOLLOWS_MS;
    if (from.pulling) {
      tap();
      showFor(PLEASED, SPRING_MS);
      letGo();
      say(SAID.stretch(called));
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    // From the page to the drawing's own units.
    const x = box.width > 0 ? ((e.clientX - box.left) / box.width) * 96 : 49;
    const y = box.height > 0 ? ((e.clientY - box.top) / box.height) * 92 : 75;
    const kind = ANSWERS[spotAt(x, y)];
    respond(kind, x < 49 ? -1 : 1);
    say(SAID[kind](called));
  };

  const cancel = (e: PointerEvent) => {
    if (finger.current?.id !== e.pointerId) return;
    finger.current = null;
    setLook(RESTING);
    letGo();
  };

  /** Its eyes follow whatever moves near it. */
  const watch = (e: PointerEvent) => {
    clearTimeout(watching.current);
    lookAt({ x: e.clientX, y: e.clientY });
  };
  const stopWatching = () => {
    clearTimeout(watching.current);
    watching.current = setTimeout(() => {
      lookAt(null);
    }, 700);
  };

  return (
    <section className="screen play" aria-labelledby="play-title">
      <div className="play-head">
        <h1 id="play-title" ref={headingRef} tabIndex={-1}>
          Play with {name ?? 'your companion'}
        </h1>
        <p className="hint">
          {night
            ? 'It’s late, so I’m a little sleepy.'
            : 'Poke me, pull me, pop the bubbles. There’s nothing to win.'}
        </p>
      </div>

      <div
        className="play-stage"
        onPointerDown={watch}
        onPointerMove={watch}
        onPointerUp={stopWatching}
        onPointerCancel={stopWatching}
        onPointerLeave={stopWatching}
      >
        <button
          ref={pebble}
          type="button"
          className="companion-touch play-pebble"
          aria-label={`Tickle ${name ?? 'your companion'}`}
          data-glow={look.glow}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onContextMenu={(e) => {
            if (finger.current) e.preventDefault();
          }}
          // Enter, Space and screen readers; the click after a pointer has been answered already.
          onClick={(e) => {
            const answered = e.timeStamp < clickDue.current;
            clickDue.current = 0;
            if (answered) return;
            respond('tickle');
            say(SAID.tickle(called));
          }}
        >
          <Companion
            mood={night ? 'sleepy' : look.mood}
            face={look.face}
            wears={wears}
            size={176}
            animated
          />
        </button>
        {/* For the eye and the finger only: they leave by themselves, and popping does nothing else. */}
        <div className="bubbles" aria-hidden="true">
          {bubbles.map((b) => (
            <span
              key={b.id}
              className="play-bubble"
              data-popped={b.popped || undefined}
              style={
                {
                  '--left': `${String(b.left)}%`,
                  '--size': `${String(b.size)}px`,
                  '--drift': `${String(b.drift)}px`,
                  '--wait': `${String(b.delay)}ms`,
                } as CSSProperties
              }
              onPointerDown={() => {
                if (!b.popped) popBubble(b.id);
              }}
            >
              <span className="play-bubble-skin" />
            </span>
          ))}
        </div>
      </div>
      <p className="visually-hidden" role="status">
        {said}
      </p>

      <div className="play-things">
        <div className="play-toys" role="group" aria-label="Things to do together">
          <Toy
            label="Pat"
            icon="M4 17c2-6 5-9 8-9s6 3 8 9M8 4l1 1.5M12 2.5V5M16 4l-1 1.5"
            onClick={() => {
              respond('pat');
              say(SAID.pat(called));
            }}
          />
          <Toy
            label="Tickle"
            icon="M3 9q3-4 6 0t6 0 6 0M3 16q3-4 6 0t6 0 6 0"
            onClick={() => {
              respond('tickle');
              say(SAID.tickle(called));
            }}
          />
          <Toy
            label="Stretch"
            icon="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"
            onClick={() => {
              tap();
              showFor(PLEASED, SPRING_MS + 400);
              stretch();
              say(SAID.stretch(called));
            }}
          />
          <Toy
            label="Bubbles"
            icon="M9 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM17.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"
            onClick={blowBubbles}
          />
        </div>

        <ChoiceGroup
          legend="Dress up"
          options={WEARS_OPTIONS}
          value={wears}
          columns={5}
          onChange={(next) => {
            setPicked(next);
            setSaveError(false);
            showFor(PLEASED, 700);
            setCompanionWears(next).catch(() => {
              setPicked(null);
              setSaveError(true);
            });
          }}
        />
      </div>

      {saveError && (
        <p className="error" role="alert">
          Couldn’t save that. Please try again.
        </p>
      )}

      <ActionDock>
        <button type="button" className="btn primary" onClick={onDone}>
          Done
        </button>
      </ActionDock>
    </section>
  );
}
