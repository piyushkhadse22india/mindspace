/**
 * The companion: a small glowing pebble (Direction D). Decorative only: it is always hidden
 * from assistive technology, and every word it "says" lives in a visible SpeechBubble.
 *
 * Where it may appear: Welcome, Unload, Separate, Sort, the four ways out, Saved, History.
 * Never on Help now, the safety check or anything about a crisis (docs/design/direction-d.md).
 * On the lock screen, only the 'sleepy' mood.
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
}

const INK = '#1a1420';

function Eyes({ mood }: { mood: CompanionMood }) {
  if (mood === 'calm' || mood === 'sleepy') {
    // Closed, gently curved eyes.
    return (
      <path
        d="M33 50q5 4 10 0M55 50q5 4 10 0"
        fill="none"
        stroke={INK}
        strokeWidth="3"
        strokeLinecap="round"
      />
    );
  }
  return (
    <>
      <ellipse className="companion-eye" cx="38" cy="50" rx="4" ry="5.5" fill={INK} />
      <ellipse className="companion-eye" cx="60" cy="50" rx="4" ry="5.5" fill={INK} />
    </>
  );
}

/** Every mouth curves upwards: no mood may read as glum or judging (UX-13). */
export const MOUTHS: Record<CompanionMood, string> = {
  idle: 'M43 62q6 5 12 0',
  happy: 'M41 61q8 8 16 0',
  // Curious: a soft, open smile, as if about to ask something kind.
  curious: 'M43.5 61q5.5 1 11 0q-1 6.5-5.5 6.5t-5.5-6.5z',
  calm: 'M44 62q5 4 10 0',
  sleepy: 'M45 63q4 2 8 0',
};

export function Companion({
  mood = 'idle',
  size = 96,
  animated = false,
  halo = true,
  className,
}: Props) {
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
    >
      {halo && (
        <circle className="companion-halo" cx="49" cy="46" r="44" fill="#ffd48a" opacity="0.18" />
      )}
      <g className="companion-body">
        <path d="M10 52C10 26 28 8 50 8s38 18 38 42-18 32-40 32S10 76 10 52z" fill="#ffc97a" />
        <path
          d="M22 40c4-12 14-20 26-21"
          fill="none"
          stroke="#ffe6bf"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <Eyes mood={mood} />
        <path
          className="companion-mouth"
          d={MOUTHS[mood]}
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
        {mood === 'sleepy' && (
          <path
            d="M76 14h8l-8 9h8"
            fill="none"
            stroke="#ffe6bf"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </g>
    </svg>
  );
}
