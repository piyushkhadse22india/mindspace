import { useState, useSyncExternalStore } from 'react';
import { getPendingUpdate, subscribeToUpdates } from './updates';
import '../styles/utility.css';

interface Props {
  /**
   * Hold the notice back, e.g. on Help now and the safety check (QA-7). The update stays
   * pending and the notice appears once this turns false again.
   */
  suppressed?: boolean;
}

/** A small, polite notice when a new version is ready. Never reloads on its own. */
export function UpdatePrompt({ suppressed = false }: Props) {
  const apply = useSyncExternalStore(subscribeToUpdates, getPendingUpdate, () => null);
  const [dismissed, setDismissed] = useState(false);
  if (!apply || dismissed || suppressed) return null;

  return (
    <div className="update-prompt d-toast" role="status">
      <p>A new version of Mindspace is ready.</p>
      <div className="actions">
        <button
          type="button"
          className="btn small"
          onClick={() => {
            setDismissed(true);
          }}
        >
          Later
        </button>
        <button type="button" className="btn small primary" onClick={apply}>
          Reload
        </button>
      </div>
    </div>
  );
}
