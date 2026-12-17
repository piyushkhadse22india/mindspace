import type { Outcome } from '../../domain/routing';
import { ActStep } from './ActStep';
import { PlanStep } from './PlanStep';
import { ReleaseStep } from './ReleaseStep';
import { SootheStep } from './SootheStep';

interface Props {
  outcome: Outcome;
  thoughtId: number;
  thought: string;
  /** The step was saved. */
  onDone: () => void;
  /** "Skip this step": nothing is saved; the way out stays. */
  onSkip: () => void;
}

/** The one short step for a thought's chosen way out (spec M3). */
export function RespondStep({ outcome, ...props }: Props) {
  switch (outcome) {
    case 'act':
      return <ActStep {...props} />;
    case 'plan':
      return <PlanStep {...props} />;
    case 'soothe':
      return <SootheStep {...props} />;
    case 'release':
      return <ReleaseStep {...props} />;
  }
}
