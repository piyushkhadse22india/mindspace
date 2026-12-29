import { useEffect, useRef, useState } from 'react';
import { getOpenSteps, markStepDone, type OpenStep } from '../../data/openSteps';

interface Props {
  dumpId: number;
  /** One was just ticked: the companion is glad. */
  onDone: () => void;
}

/**
 * The small steps they wrote that aren't done yet, once, at the end (PRD R30): deciding isn't yet
 * doing. Leaving them costs nothing, and they are never brought up again (H-25).
 */
export function OpenSteps({ dumpId, onDone }: Props) {
  const [steps, setSteps] = useState<OpenStep[]>([]);
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  // Counts the ticks that couldn't be saved, so each is announced; 0 once one is saved again.
  const [failed, setFailed] = useState(0);
  // Ticks are saved in the order they were made, so the last one stands.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const saved = useRef(new Set<number>());

  useEffect(() => {
    let cancelled = false;
    getOpenSteps(dumpId)
      .then((found) => {
        if (!cancelled) setSteps(found);
      })
      // Nothing is lost: the step stays in History.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [dumpId]);

  if (steps.length === 0) return null;

  const show = (id: number, done: boolean) => {
    setTicked((before) => {
      const next = new Set(before);
      if (done) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const tick = (id: number, done: boolean) => {
    show(id, done);
    if (done) onDone();
    saving.current = saving.current
      .then(() => markStepDone(id, done))
      .then(
        () => {
          if (done) saved.current.add(id);
          else saved.current.delete(id);
          setFailed(0);
        },
        () => {
          // Back to what is really saved, however fast it was ticked and unticked.
          show(id, saved.current.has(id));
          setFailed((n) => n + 1);
        },
      );
  };

  return (
    <section className="d-card open-steps" aria-labelledby="open-steps-title">
      <h2 id="open-steps-title">If you feel like it now:</h2>
      <ul>
        {steps.map(({ thoughtId, words }) => (
          <li key={thoughtId}>
            <label className="check">
              <input
                type="checkbox"
                checked={ticked.has(thoughtId)}
                onChange={(e) => {
                  tick(thoughtId, e.target.checked);
                }}
              />
              <span>{words}</span>
            </label>
          </li>
        ))}
      </ul>
      {failed > 0 && (
        <p key={failed} className="error" role="alert">
          Couldn’t save that tick. Please try again.
        </p>
      )}
    </section>
  );
}
