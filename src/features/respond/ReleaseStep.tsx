import { useState } from 'react';
import { saveResponse } from '../../data/responses';
import { SAVE_ERROR, StepLayout } from './StepLayout';

interface Props {
  thoughtId: number;
  thought: string;
  onDone: () => void;
}

export function ReleaseStep({ thoughtId, thought, onDone }: Props) {
  const [error, setError] = useState<string | null>(null);

  const release = async () => {
    try {
      await saveResponse(thoughtId, { kind: 'release' });
      onDone();
    } catch {
      setError(SAVE_ERROR);
    }
  };

  return (
    <StepLayout title="Step back from it" error={error}>
      <p className="calm">I&rsquo;m noticing the thought that&hellip;</p>
      <blockquote className="thought">{thought}</blockquote>
      <p className="hint">
        A thought is something your mind does. It isn&rsquo;t always a fact, and it doesn&rsquo;t
        need an answer right now.
      </p>
      <div className="actions">
        <button type="button" className="btn" onClick={onDone}>
          Not now
        </button>
        <button type="button" className="btn primary" onClick={() => void release()}>
          Let it rest
        </button>
      </div>
    </StepLayout>
  );
}
