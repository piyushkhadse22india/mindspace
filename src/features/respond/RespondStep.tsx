import type { ReleasePlace } from '../../domain/release';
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
  /** Which part of Release is open. `onReleaseWords` keeps what is typed without moving. */
  release: ReleasePlace;
  onRelease: (place: ReleasePlace) => void;
  onReleaseWords: (place: ReleasePlace) => void;
  /** What they would tell a friend, as it was kept, and when that changes. */
  said: string;
  onSaid: (words: string) => void;
  mayPretend: boolean;
  /** What is in the box of Act or Plan, and when that changes. */
  words: string;
  onWords: (words: string) => void;
  /** What was kept of it when the step opened. */
  stored: string;
  /** "A little": only a part of it is theirs to change. */
  partly: boolean;
  /** The step was saved. */
  onDone: () => void;
  /** "Skip this step": nothing is saved; the way out stays. */
  onSkip: () => void;
  /** Words written in the step call for the safety question. */
  onSafetyQuestion: () => void;
}

/** The one short step for a thought's chosen way out (spec M3). */
export function RespondStep({
  outcome,
  thoughtId,
  thought,
  soothe,
  onSoothe,
  release,
  onRelease,
  onReleaseWords,
  said,
  onSaid,
  mayPretend,
  words,
  onWords,
  stored,
  partly,
  onDone,
  onSkip,
  onSafetyQuestion,
}: Props) {
  const props = { thoughtId, thought, onDone, onSkip };
  const box = { partly, words, onWords, stored, onSafetyQuestion };
  switch (outcome) {
    case 'act':
      return <ActStep {...props} {...box} />;
    case 'plan':
      return <PlanStep {...props} {...box} />;
    case 'soothe':
      return <SootheStep {...props} place={soothe} onPlace={onSoothe} />;
    case 'release':
      return (
        <ReleaseStep
          {...props}
          said={said}
          onSaid={onSaid}
          place={release}
          onPlace={onReleaseWords}
          onMove={onRelease}
          mayPretend={mayPretend}
          onSafetyQuestion={onSafetyQuestion}
        />
      );
  }
}
