/** Paced breathing for Soothe: in 4 s, out 6 s, for 60 s (six breaths a minute). */
export const BREATH_IN_MS = 4_000;
export const BREATH_OUT_MS = 6_000;
export const BREATHING_TOTAL_MS = 60_000;
const CYCLE_MS = BREATH_IN_MS + BREATH_OUT_MS;

export type BreathPhase = 'in' | 'out' | 'done';

export interface BreathingState {
  phase: BreathPhase;
  /** Whole seconds left in the current phase, counting down to 1. */
  phaseSecondsLeft: number;
  /** Whole seconds left in the exercise. */
  totalSecondsLeft: number;
}

export function breathingState(elapsedMs: number): BreathingState {
  const elapsed = Math.max(0, elapsedMs);
  if (elapsed >= BREATHING_TOTAL_MS)
    return { phase: 'done', phaseSecondsLeft: 0, totalSecondsLeft: 0 };
  const inCycle = elapsed % CYCLE_MS;
  const phase: BreathPhase = inCycle < BREATH_IN_MS ? 'in' : 'out';
  const phaseEnd = phase === 'in' ? BREATH_IN_MS : CYCLE_MS;
  return {
    phase,
    phaseSecondsLeft: Math.ceil((phaseEnd - inCycle) / 1000),
    totalSecondsLeft: Math.ceil((BREATHING_TOTAL_MS - elapsed) / 1000),
  };
}

/** How much of the minute has passed, from 0 to 1. */
export function breathingProgress(elapsedMs: number): number {
  return Math.min(1, Math.max(0, elapsedMs) / BREATHING_TOTAL_MS);
}

/** The same, moving only once per whole breath: progress without movement (reduced motion). */
export function breathingProgressByBreath(elapsedMs: number): number {
  return breathingProgress(Math.floor(Math.max(0, elapsedMs) / CYCLE_MS) * CYCLE_MS);
}
