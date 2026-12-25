import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useState } from 'react';
import { getCompanionTouch, setCompanionTouch } from '../data/settings';
import { loadHapticsPreference, setHapticsPreference, tap } from '../lib/haptics';

/** "Comfort" in Your data: touching the companion (on by default) and vibration (off by default). */
export function ComfortSettings() {
  const id = useId();
  return (
    <section className="group" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Comfort</h2>
      <Switch
        title="Touch the companion"
        hint="It squishes and smiles when you tap or stroke it. Off keeps it still."
        read={getCompanionTouch}
        write={setCompanionTouch}
        fallback={true}
      />
      <Switch
        title="Gentle vibration"
        hint="A tiny tap when you choose an answer or touch the companion (on phones that support it)."
        read={loadHapticsPreference}
        write={async (on) => {
          await setHapticsPreference(on);
          if (on) tap();
        }}
        fallback={false}
      />
    </section>
  );
}

interface SwitchProps {
  title: string;
  hint: string;
  read: () => Promise<boolean>;
  write: (on: boolean) => Promise<void>;
  /** Shown when the setting can't be read. */
  fallback: boolean;
}

/** One stored on/off setting. It follows the table, so "Delete everything" resets it on screen. */
function Switch({ title, hint, read, write, fallback }: SwitchProps) {
  const hintId = useId();
  const stored = useLiveQuery(() => read().catch(() => fallback), []);
  // What was just chosen, until the table says the same: the tick never waits for storage.
  const [chosen, setChosen] = useState<boolean | null>(null);
  if (chosen !== null && chosen === stored) setChosen(null);

  return (
    <div className="comfort-option">
      <label className="check">
        <input
          type="checkbox"
          checked={chosen ?? stored ?? fallback}
          disabled={stored === undefined}
          aria-describedby={hintId}
          onChange={(e) => {
            const next = e.target.checked;
            setChosen(next);
            write(next).catch(() => {
              setChosen(null);
            });
          }}
        />
        <span>{title}</span>
      </label>
      <p id={hintId} className="hint">
        {hint}
      </p>
    </div>
  );
}
