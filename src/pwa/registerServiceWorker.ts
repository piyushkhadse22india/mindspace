import { setUpdateReady } from './updates';

interface Options {
  swUrl: string;
  scope: string;
  container?: ServiceWorkerContainer | undefined;
  reload?: () => void;
}

/**
 * Registers the offline worker (ADR 0010). A new version waits until the person taps Reload
 * in the update prompt; it is never applied on its own, so nobody loses words mid-unload.
 */
export async function registerServiceWorker({
  swUrl,
  scope,
  container = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
  reload = () => {
    window.location.reload();
  },
}: Options): Promise<ServiceWorkerRegistration | null> {
  if (!container) return null;
  const registration = await container.register(swUrl, { scope });

  let reloading = false;
  container.addEventListener('controllerchange', () => {
    // Only reload for an update the person asked for, and only once.
    if (reloading) reload();
  });

  const offer = (worker: ServiceWorker) => {
    setUpdateReady(() => {
      reloading = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    });
  };

  if (registration.waiting && container.controller) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      // With no controller this is the first install, not an update.
      if (worker.state === 'installed' && container.controller) offer(worker);
    });
  });

  // Look for a new version whenever the app comes back to the foreground.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
  });

  return registration;
}
