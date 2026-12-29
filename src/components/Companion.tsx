import { useId } from 'react';
import type { Wears } from '../domain/companionPlay';
import type { TouchFace } from '../domain/companionTouch';
import '../styles/companion.css';

/**
 * The companion: a small glowing pebble (Direction D). The drawing is always hidden from assistive
 * technology, and every word it "says" lives in a visible SpeechBubble. Where it may be touched it
 * is wrapped in a button: use TouchCompanion there (ADR 0014).
 *
 * Where it may appear: Welcome, Unload, Separate, Sort, the four ways out, Saved, History, and its
 * own card in Settings. Never on Help now, the safety check or anything about a crisis
 * (docs/design/direction-d.md). On the lock screen, only the 'sleepy' mood.
 */
export type CompanionMood = 'idle' | 'happy' | 'curious' | 'calm' | 'sleepy';

interface Props {
  mood?: CompanionMood;
  /** Rendered width in px; height follows the artwork's ratio. */
  size?: number;
  /** Gentle bob, blink and glow. CSS turns it off under reduced motion. */
  animated?: boolean;
  /** Soft glow behind the pebble, for dark grounds. */
  halo?: boolean;
  className?: string;
  /** What a touch shows on its face, over the mood. Only TouchCompanion passes it. */
  face?: TouchFace;
  /** Looks down at the words being written. */
  lookingDown?: boolean;
  /** What the person dressed it in (R28). */
  wears?: Wears;
}

const INK = '#1a1420';

const isEyesClosed = (mood: CompanionMood) => mood === 'calm' || mood === 'sleepy';

/** Every mouth curves upwards: no mood may read as glum or judging (UX-13). */
export const MOUTHS: Record<CompanionMood, string> = {
  idle: 'M43 62q6 5 12 0',
  happy: 'M41 61q8 8 16 0',
  // Curious: a soft, open smile, as if about to ask something kind.
  curious: 'M43.5 61q5.5 1 11 0q-1 6.5-5.5 6.5t-5.5-6.5z',
  calm: 'M44 62q5 4 10 0',
  sleepy: 'M45 63q4 2 8 0',
};

/** The same mouths, touched: each smile widens and keeps its character. */
export const TOUCHED_MOUTHS: Record<CompanionMood, string> = {
  idle: 'M40.5 60.5q8.5 9 17 0',
  happy: 'M39.5 60q9.5 10.5 19 0',
  curious: 'M42 60q7 1.4 14 0q-1 8.5-7 8.5t-7-8.5z',
  calm: 'M41.5 61q7.5 7 15 0',
  sleepy: 'M42.5 62q6.5 5 13 0',
};

function Lids({ className }: { className?: string }) {
  // Closed, gently curved eyes.
  return (
    <path
      className={className}
      d="M33 50q5 4 10 0M55 50q5 4 10 0"
      fill="none"
      stroke={INK}
      strokeWidth="3"
      strokeLinecap="round"
    />
  );
}

/** Touchable open eyes also hold their smiling and closed shapes: CSS shows one (companion.css). */
function Eyes({ mood, touchable }: { mood: CompanionMood; touchable: boolean }) {
  if (isEyesClosed(mood)) return <Lids />;
  return (
    <>
      <g className="companion-eyes open">
        <ellipse className="companion-eye" cx="38" cy="50" rx="4" ry="5.5" fill={INK} />
        <ellipse className="companion-eye" cx="60" cy="50" rx="4" ry="5.5" fill={INK} />
      </g>
      {touchable && (
        <>
          <path
            className="companion-eyes smiling"
            d="M32.5 52.5q5.5-7.5 11 0M54.5 52.5q5.5-7.5 11 0"
            fill="none"
            stroke={INK}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <Lids className="companion-eyes closed" />
        </>
      )}
    </>
  );
}

/** Drawn on the body, so it squashes and stretches along. */
function Worn({ wears }: { wears: Wears }) {
  switch (wears) {
    case 'none':
      return null;
    case 'leaf':
      return (
        <g className="companion-worn">
          <path
            d="M50 11q0-6 1-9"
            fill="none"
            stroke="#3f8f63"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M51 3c2-11 11-16 23-14-1 11-11 17-23 14z" fill="#7fcf9a" />
          <path d="M51 4c-3-8-10-11-18-9 1 8 9 12 18 9z" fill="#5fb583" />
        </g>
      );
    case 'flower':
      return (
        <g className="companion-worn">
          {[0, 72, 144, 216, 288].map((turn) => (
            <ellipse
              key={turn}
              cx="25"
              cy="10.5"
              rx="4.6"
              ry="6"
              fill="#ffe3ee"
              transform={`rotate(${String(turn)} 25 18)`}
            />
          ))}
          <circle cx="25" cy="18" r="4" fill="#e8912d" />
        </g>
      );
    case 'scarf':
      return (
        <g className="companion-worn">
          <path d="M64 74l11-3 4 17q-5 3-11 2z" fill="#3f7f98" />
          <path d="M14.5 66c17 10 51 10 70-1l-4 9c-17 10-45 10-61 1z" fill="#5b9db5" />
        </g>
      );
    case 'hat':
      return (
        <g className="companion-worn">
          <path d="M23 22C25 5 37-3 50-3s25 8 27 24c-16-7-38-7-54 1z" fill="#7c8fcb" />
          <path d="M19.5 22c18-9 43-9 61-1l1 8c-19-8-44-8-63 1z" fill="#aab8e6" />
          <circle cx="50" cy="-4" r="6.5" fill="#dfe6fb" />
        </g>
      );
  }
}

export function Companion({
  mood = 'idle',
  size = 96,
  animated = false,
  halo = true,
  className,
  face,
  lookingDown = false,
  wears = 'none',
}: Props) {
  const glowId = useId();
  const touchable = face !== undefined;
  const mouths = face === undefined || face === 'rest' ? MOUTHS : TOUCHED_MOUTHS;
  const classes = ['companion', animated ? 'animated' : '', className ?? ''].filter(Boolean);
  return (
    <svg
      className={classes.join(' ')}
      width={size}
      height={Math.round((size * 92) / 96)}
      viewBox="0 0 96 92"
      aria-hidden="true"
      focusable="false"
      data-mood={mood}
      data-face={face}
      data-look={lookingDown ? 'down' : undefined}
    >
      {halo && (
        <g className="companion-light">
          <radialGradient id={glowId}>
            <stop className="companion-glow-stop" offset="40%" stopOpacity="0.7" />
            <stop className="companion-glow-stop" offset="60%" stopOpacity="0.46" />
            <stop className="companion-glow-stop" offset="78%" stopOpacity="0.15" />
            <stop className="companion-glow-stop" offset="100%" stopOpacity="0" />
          </radialGradient>
          <circle className="companion-halo" cx="49" cy="46" r="68" fill={`url(#${glowId})`} />
          {touchable && (
            <circle className="companion-flare" cx="49" cy="46" r="68" fill={`url(#${glowId})`} />
          )}
        </g>
      )}
      {/* One layer per movement, so each can start or stop without upsetting the others. */}
      <g className="companion-act">
        <g className="companion-squash">
          <g className="companion-body">
            <path d="M10 52C10 26 28 8 50 8s38 18 38 42-18 32-40 32S10 76 10 52z" fill="#ffc97a" />
            <path
              d="M22 40c4-12 14-20 26-21"
              fill="none"
              stroke="#ffe6bf"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <g className="companion-face">
              {touchable && (
                <g className="companion-cheeks" fill="#ff9a62">
                  <ellipse cx="29.5" cy="59" rx="5" ry="3.2" />
                  <ellipse cx="68.5" cy="59" rx="5" ry="3.2" />
                </g>
              )}
              <Eyes mood={mood} touchable={touchable} />
              <path
                className="companion-mouth"
                d={mouths[mood]}
                fill={mood === 'curious' ? INK : 'none'}
                stroke={INK}
                strokeWidth={mood === 'curious' ? 2 : 3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {mood === 'curious' && (
                // One softly raised brow: interested, not puzzled.
                <path
                  d="M55 40q5-4 10-1"
                  fill="none"
                  stroke={INK}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
            </g>
            <Worn wears={wears} />
            {mood === 'sleepy' && (
              <path
                transform={wears === 'hat' ? 'translate(8 -8)' : undefined}
                d="M76 14h8l-8 9h8"
                fill="none"
                stroke="#ffe6bf"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>
        </g>
      </g>
    </svg>
  );
}
