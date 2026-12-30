import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './registerServiceWorker';
import { getPendingUpdate, setUpdateReady } from './updates';

class FakeTarget {
  private handlers = new Map<string, (() => void)[]>();
  addEventListener(type: string, fn: () => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
  }
  fire(type: string) {
    for (const fn of this.handlers.get(type) ?? []) fn();
  }
}

class FakeWorker extends FakeTarget {
  state = 'installing';
  postMessage = vi.fn();
}

class FakeRegistration extends FakeTarget {
  active: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  update = vi.fn(() => Promise.resolve());
}

function setup({ controlled, waiting }: { controlled: boolean; waiting?: FakeWorker }) {
  const registration = new FakeRegistration();
  if (waiting) registration.waiting = waiting;
  if (controlled) registration.active = new FakeWorker();
  const container = Object.assign(new FakeTarget(), {
    controller: controlled ? {} : null,
    register: vi.fn(() => Promise.resolve(registration)),
  });
  const reload = vi.fn();
  return { registration, container, reload };
}

afterEach(() => {
  setUpdateReady(null);
});

describe('registerServiceWorker', () => {
  it('does nothing where service workers are unsupported', async () => {
    expect(
      await registerServiceWorker({ swUrl: '/sw.js', scope: '/', container: undefined }),
    ).toBeNull();
  });

  // Safari's engine may hand the page to the new worker before it says that it is installed.
  it.each([
    ['', false],
    [', even once it already runs the page', true],
  ])('registers at the given scope and offers nothing on the first install%s', async (_, early) => {
    const { registration, container, reload } = setup({ controlled: false });
    await registerServiceWorker({
      swUrl: '/mindspace/sw.js',
      scope: '/mindspace/',
      container: container as unknown as ServiceWorkerContainer,
      reload,
    });
    expect(container.register).toHaveBeenCalledWith('/mindspace/sw.js', { scope: '/mindspace/' });
    const worker = new FakeWorker();
    registration.installing = worker;
    registration.fire('updatefound');
    if (early) {
      container.controller = worker;
      registration.active = worker;
    }
    worker.state = 'installed';
    worker.fire('statechange');
    expect(getPendingUpdate()).toBeNull();
  });

  it('offers a waiting update and reloads only after the person applies it', async () => {
    const waiting = new FakeWorker();
    const { container, reload } = setup({ controlled: true, waiting });
    await registerServiceWorker({
      swUrl: '/sw.js',
      scope: '/',
      container: container as unknown as ServiceWorkerContainer,
      reload,
    });
    container.fire('controllerchange'); // e.g. another tab: must not reload this one
    expect(reload).not.toHaveBeenCalled();

    const apply = getPendingUpdate();
    expect(apply).not.toBeNull();
    apply?.();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    container.fire('controllerchange');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('offers an update found later, and checks again when the app is shown', async () => {
    const { registration, container, reload } = setup({ controlled: true });
    await registerServiceWorker({
      swUrl: '/sw.js',
      scope: '/',
      container: container as unknown as ServiceWorkerContainer,
      reload,
    });
    const worker = new FakeWorker();
    registration.installing = worker;
    registration.fire('updatefound');
    worker.state = 'installed';
    worker.fire('statechange');
    expect(getPendingUpdate()).not.toBeNull();

    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).toHaveBeenCalled();
  });
});
