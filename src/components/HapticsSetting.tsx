import { useEffect, useId, useState } from 'react';
import { loadHapticsPreference, setHapticsPreference, tap } from '../lib/haptics';

/** "Your data" toggle for opt-in haptics. Off by default. */
export function HapticsSetting() {
  const id = useId();
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadHapticsPreference()
      .then((value) => {
        if (!cancelled) setOn(value);
      })
      .catch(() => {
        if (!cancelled) setOn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="group" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Gentle vibration</h2>
      <label className="check">
        <input
          type="checkbox"
          checked={on === true}
          disabled={on === null}
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            setHapticsPreference(next)
              .then(() => {
                if (next) tap();
              })
              .catch(() => {
                setOn(!next);
              });
          }}
        />
        <span>A tiny tap when you choose an answer (on phones that support it)</span>
      </label>
    </section>
  );
}
