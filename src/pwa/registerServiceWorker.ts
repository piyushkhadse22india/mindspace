import { setUpdateReady } from './updates';

interface Options {
  swUrl: string;
  scope: string;
  container?: ServiceWorkerContainer | undefined;
  reload?: () => void;
}

interface TrustedTypes {
  createPolicy(
    name: string,
    rules: { createScriptURL: (url: string) => string },
  ): { createScriptURL(url: string): string };
}

/**
 * The page's policy (vite.config.ts) only lets a script address through that says it is trusted
 * (SEC-16). This is the only one there is, and it only ever passes our own worker.
 */
function trusted(swUrl: string): string {
  const { trustedTypes } = globalThis as { trustedTypes?: TrustedTypes };
  if (!trustedTypes) return swUrl;
  return trustedTypes
    .createPolicy('mindspace-worker', {
      createScriptURL: (url) => {
        if (url !== swUrl) throw new TypeError('Not the Mindspace worker');
        return url;
      },
    })
    .createScriptURL(swUrl);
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
  const registration = await container.register(trusted(swUrl), { scope });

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

  // Something newer than what is running already. On a first visit nothing is, and Safari's engine
  // may have handed the page to the new worker before it says that it is installed, so whether the
  // page has a controller doesn't tell the two apart.
  const isUpdate = (worker: ServiceWorker) =>
    registration.active !== null && registration.active !== worker;

  if (registration.waiting && isUpdate(registration.waiting)) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && isUpdate(worker)) offer(worker);
    });
  });

  // Look for a new version whenever the app comes back to the foreground.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
  });

  return registration;
}
