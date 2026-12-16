/** A tiny store holding "a new version is waiting", for the update prompt. */
export type ApplyUpdate = () => void;

let pending: ApplyUpdate | null = null;
const listeners = new Set<() => void>();

export function setUpdateReady(apply: ApplyUpdate | null): void {
  pending = apply;
  for (const listener of listeners) listener();
}

export function subscribeToUpdates(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPendingUpdate(): ApplyUpdate | null {
  return pending;
}
