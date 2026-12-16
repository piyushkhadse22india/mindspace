import { useEffect, useState } from 'react';

/** Milliseconds since the component mounted, updated a few times a second. */
export function useElapsed(tickMs = 250): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      setElapsed(Date.now() - start);
    }, tickMs);
    return () => {
      clearInterval(id);
    };
  }, [tickMs]);
  return elapsed;
}
