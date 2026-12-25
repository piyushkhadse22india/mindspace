import { Companion, type CompanionMood } from './Companion';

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
}

/** The companion where it can be touched (ADR 0014). */
export function TouchCompanion({ mood, size, halo, className }: TouchCompanionProps) {
  return (
    <Companion
      {...(mood ? { mood } : {})}
      {...(size ? { size } : {})}
      {...(halo === undefined ? {} : { halo })}
      {...(className ? { className } : {})}
      animated
    />
  );
}
