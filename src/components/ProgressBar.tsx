interface Props {
  /** How many are done. */
  done: number;
  total: number;
}

/** So the bar shows as a bar from the first one on, before anything is done. */
const LEAST = 0.06;

/**
 * A soft track that fills with what is done, not with what is on screen (UX-26). For the eye only: the
 * heading beside it says the same in words, once (A11Y-17).
 */
export function ProgressBar({ done, total }: Props) {
  const part = Math.min(Math.max(LEAST, done / Math.max(1, total)), 1);
  return (
    <div className="progress" aria-hidden="true">
      <div className="progress-fill" style={{ width: `${String(Math.round(part * 100))}%` }} />
    </div>
  );
}
