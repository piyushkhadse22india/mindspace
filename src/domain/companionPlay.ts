/**
 * Playing with the companion (R28, ADR 0016): how it stretches, where it is ticklish, its bubbles
 * and what it can wear. The same touch always gets the same answer. There is nothing to win, unlock,
 * count or miss, and nothing here is ever recorded except what it wears.
 *
 * Pure: positions are in the drawing's own units (viewBox 96 × 92), times in ms.
 */

/* ---------- What it wears ---------- */

export const WEARS = ['none', 'leaf', 'flower', 'scarf', 'hat'] as const;
export type Wears = (typeof WEARS)[number];

export function isWears(value: unknown): value is Wears {
  return WEARS.some((w) => w === value);
}

/* ---------- Where it is touched ---------- */

export type Spot = 'head' | 'cheek' | 'tummy';
export type Answer = 'pat' | 'boop' | 'tickle';

/** The top of the pebble is its head; beside the smile, its cheeks; the rest is ticklish. */
export function spotAt(x: number, y: number): Spot {
  if (y < 36) return 'head';
  return y < 68 && Math.abs(x - 49) > 14 ? 'cheek' : 'tummy';
}

export const ANSWERS: Record<Spot, Answer> = { head: 'pat', cheek: 'boop', tummy: 'tickle' };

/** How long each answer takes, in ms. companion-play.css plays them for as long. */
export const ANSWER_MS: Record<Answer, number> = { pat: 1100, boop: 700, tickle: 900 };

/* ---------- Stretching ---------- */

/** Less than this is a poke, not a pull. */
export const PULL_FROM_PX = 8;
/** The finger is this far away when the pebble has given half of what it can. */
const HALF_WAY_PX = 110;

/** How far it is pulled, from -1 to 1 each way: it gives less the further it goes, and never tears. */
export interface Pull {
  readonly x: number;
  readonly y: number;
}

export const NO_PULL: Pull = { x: 0, y: 0 };

export function pullFrom(dx: number, dy: number): Pull {
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return NO_PULL;
  const give = distance / (distance + HALF_WAY_PX);
  return { x: (dx / distance) * give, y: (dy / distance) * give };
}

export interface Shape {
  readonly skew: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

/** Its base stays put: up makes it tall and thin, down flat and wide, sideways makes it lean. */
export function shapeOf({ x, y }: Pull): Shape {
  const scaleY = Math.max(0.55, 1 - y * (y < 0 ? 0.9 : 0.6));
  // As much pebble as before, however it is stretched.
  return { skew: -x * 38, scaleX: 1 / Math.sqrt(scaleY), scaleY };
}

/* ---------- Springing back ---------- */

export interface Spring {
  readonly at: Pull;
  readonly speed: Pull;
}

const STIFFNESS = 190;
const DAMPING = 9;
const STEP_S = 1 / 120;
/** A page that was in the background catches up with at most this much. */
const MAX_FRAME_S = 0.05;

const RESTING_AT = 0.004;
const RESTING_SPEED = 0.03;

/** Moves the spring towards `to` for one frame, in small fixed steps so it never blows up. */
export function springOn({ at, speed }: Spring, to: Pull, frameMs: number): Spring {
  let [x, y, vx, vy] = [at.x, at.y, speed.x, speed.y];
  const seconds = Math.min(MAX_FRAME_S, Math.max(0, frameMs / 1000));
  for (let left = seconds; left > 1e-6; left -= STEP_S) {
    const dt = Math.min(left, STEP_S);
    vx += (-STIFFNESS * (x - to.x) - DAMPING * vx) * dt;
    vy += (-STIFFNESS * (y - to.y) - DAMPING * vy) * dt;
    x += vx * dt;
    y += vy * dt;
  }
  return { at: { x, y }, speed: { x: vx, y: vy } };
}

export function isAtRest({ at, speed }: Spring, to: Pull = NO_PULL): boolean {
  return (
    Math.hypot(at.x - to.x, at.y - to.y) < RESTING_AT &&
    Math.hypot(speed.x, speed.y) < RESTING_SPEED
  );
}

/* ---------- Looking ---------- */

/** How far the eyes travel, in the drawing's units. */
const MAX_LOOK = 5;

/** Where the face goes to look at something `dx`, `dy` px away: a little for near, never far. */
export function lookTowards(dx: number, dy: number): Pull {
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return NO_PULL;
  const reach = MAX_LOOK * Math.min(1, distance / 120);
  return { x: (dx / distance) * reach, y: (dy / distance) * reach };
}

/* ---------- Bubbles ---------- */

export const BUBBLES_AT_ONCE = 4;
export const MAX_BUBBLES = 12;
/** How long one is in the air. They only ever come when asked for. */
export const BUBBLE_MS = 4_800;
export const POP_MS = 220;

export interface Bubble {
  readonly id: number;
  /** Where it rises, in % of the stage's width. */
  readonly left: number;
  readonly size: number;
  /** Sideways drift in px on the way up. */
  readonly drift: number;
  readonly delay: number;
  readonly popped: boolean;
}

/** One fixed round of bubbles: the same every time, so there is never a rare one to wait for. */
const ROUND = [
  { left: 12, size: 58, drift: 10, delay: 0 },
  { left: 80, size: 66, drift: -12, delay: 300 },
  { left: 27, size: 50, drift: -8, delay: 900 },
  { left: 91, size: 52, drift: -10, delay: 1_200 },
] as const;

/** Blows a round. When the air is full, nothing more comes until some have gone. */
export function blow(bubbles: readonly Bubble[], nextId: number): readonly Bubble[] {
  if (bubbles.length + BUBBLES_AT_ONCE > MAX_BUBBLES) return bubbles;
  return [...bubbles, ...ROUND.map((b, i) => ({ ...b, id: nextId + i, popped: false }))];
}

export function pop(bubbles: readonly Bubble[], id: number): readonly Bubble[] {
  return bubbles.map((b) => (b.id === id ? { ...b, popped: true } : b));
}

export function gone(bubbles: readonly Bubble[], ids: readonly number[]): readonly Bubble[] {
  return bubbles.filter((b) => !ids.includes(b.id));
}
