interface Props {
  /** Steps done or the current step, from 1. */
  value: number;
  max: number;
  /** Accessible name, e.g. "Thought 1 of 3". */
  label: string;
}

/** A soft track with an amber fill. Announced as a progress bar with its label. */
export function ProgressBar({ value, max, label }: Props) {
  const safeMax = Math.max(1, max);
  const clamped = Math.min(Math.max(0, value), safeMax);
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
    >
      <div className="progress-fill" style={{ width: `${String((clamped / safeMax) * 100)}%` }} />
    </div>
  );
}
