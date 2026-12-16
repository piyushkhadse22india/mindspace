import { useId } from 'react';

interface Props {
  /** Amber for most screens; lilac for Release. */
  tone?: 'amber' | 'lilac';
}

/**
 * One soft light source in the corner of the night ground. Purely decorative: fixed behind
 * all content, hidden from assistive technology, and never intercepting a tap.
 */
export function GlowBackdrop({ tone = 'amber' }: Props) {
  const id = useId();
  const inner = tone === 'amber' ? '#ffd48a' : '#cbbcff';
  const outer = tone === 'amber' ? '#4c7fa8' : '#0f2233';
  return (
    <svg
      className={`glow-backdrop ${tone}`}
      viewBox="0 0 400 400"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={id} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={inner} stopOpacity={tone === 'amber' ? 0.4 : 0.3} />
          <stop offset="60%" stopColor={outer} stopOpacity={tone === 'amber' ? 0.14 : 0} />
          <stop offset="100%" stopColor="#0f2233" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="200" r="200" fill={`url(#${id})`} />
    </svg>
  );
}
