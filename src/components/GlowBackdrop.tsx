import type { Outcome } from '../domain/routing';
import { useCurrentLight } from '../lib/wayOutLight';

export type GlowTone = 'amber' | Outcome;

const TONES: readonly GlowTone[] = ['amber', 'act', 'plan', 'soothe', 'release'];

interface Props {
  /** Defaults to the light of the way out that is open, or amber when none is. */
  tone?: GlowTone;
}

/**
 * One soft light source behind the night ground: amber in the corner, or low and centred in the
 * colour of the way out that is open. All of them are always here, so one can fade into the next.
 * Purely decorative: behind all content, hidden from assistive technology, never taking a tap.
 */
export function GlowBackdrop({ tone }: Props) {
  const open = useCurrentLight();
  const lit = tone ?? open ?? 'amber';
  return (
    <div className="glow-backdrop" data-tone={lit} aria-hidden="true">
      {TONES.map((t) => (
        <span key={t} className={t === lit ? 'glow-light lit' : 'glow-light'} data-light={t} />
      ))}
    </div>
  );
}
