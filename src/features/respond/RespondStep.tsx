import type { Outcome } from '../../domain/routing';
import type { SoothePlace } from '../../domain/soothe';
import { ActStep } from './ActStep';
import { PlanStep } from './PlanStep';
import { ReleaseStep } from './ReleaseStep';
import { SootheStep } from './SootheStep';

interface Props {
  outcome: Outcome;
  thoughtId: number;
  thought: string;
  /** Which part of Soothe is open, and how to move to another. */
  soothe: SoothePlace;
  onSoothe: (place: SoothePlace) => void;
  /** The step was saved. */
  onDone: () => void;
  /** "Skip this step": nothing is saved; the way out stays. */
  onSkip: () => void;
}

/** The one short step for a thought's chosen way out (spec M3). */
export function RespondStep({ outcome, soothe, onSoothe, ...props }: Props) {
  switch (outcome) {
    case 'act':
      return <ActStep {...props} />;
    case 'plan':
      return <PlanStep {...props} />;
    case 'soothe':
      return <SootheStep {...props} place={soothe} onPlace={onSoothe} />;
    case 'release':
      return <ReleaseStep {...props} />;
  }
}
