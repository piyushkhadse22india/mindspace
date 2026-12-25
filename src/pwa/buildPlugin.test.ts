import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  assertShellComplete,
  buildVersion,
  listFiles,
  precacheList,
  serviceWorkerSource,
  shellReferences,
  webManifest,
} from './buildPlugin';
import { parseLaunch } from '../domain/capture';

describe('web app manifest', () => {
  it('is installable under the project path with standalone display and maskable icon', () => {
    const m = webManifest('/mindspace/');
    expect(m).toMatchObject({
      name: 'Mindspace',
      start_url: '/mindspace/',
      scope: '/mindspace/',
      display: 'standalone',
      background_color: '#0f2233',
      theme_color: '#0f2233',
    });
    expect(m.icons.map((i) => i.src)).toEqual([
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/maskable-512.png',
    ]);
    expect(m.icons.find((i) => 'purpose' in i)?.purpose).toBe('maskable');
  });

  it('offers a "Put something down" shortcut to the start URL with the capture flag (F4)', () => {
    const m = webManifest('/mindspace/');
    expect(m.shortcuts).toHaveLength(1);
    expect(m.shortcuts[0]).toMatchObject({
      name: 'Put something down',
      url: '/mindspace/?capture=1',
    });
    expect(parseLaunch(new URL(m.shortcuts[0]?.url ?? '', SCOPE).search)).toBe('shortcut');
  });

  it('is a text-only share target, posted so the words are never in an address (ADR 0013)', () => {
    const m = webManifest('/mindspace/');
    expect(m.share_target).toEqual({
      action: '/mindspace/share',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url' },
    });
    // No files: nothing but text can be shared in.
    expect(m.share_target.params).not.toHaveProperty('files');
  });
});

describe('precache list and version', () => {
  it('lists nested files with forward slashes, excluding the worker and source maps', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mindspace-sw-'));
    await mkdir(join(dir, 'assets'));
    await Promise.all([
      writeFile(join(dir, 'index.html'), '<html>'),
      writeFile(join(dir, 'sw.js'), 'old'),
      writeFile(join(dir, 'assets', 'a.js'), 'a'),
      writeFile(join(dir, 'assets', 'a.js.map'), '{}'),
    ]);
    expect(precacheList(await listFiles(dir))).toEqual(['assets/a.js', 'index.html']);
    await rm(dir, { recursive: true });
  });

  it('changes the version when any file changes, and only then', () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    const a = buildVersion([{ path: 'index.html', data: enc('one') }]);
    expect(buildVersion([{ path: 'index.html', data: enc('one') }])).toBe(a);
    expect(buildVersion([{ path: 'index.html', data: enc('two') }])).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('service worker source', () => {
  const src = serviceWorkerSource('abc123', ['index.html', 'assets/a.js']);

  it('embeds the version and assets as JSON, safely quoted', () => {
    expect(src).toContain('const VERSION = "abc123";');
    expect(src).toContain('const ASSETS = ["index.html","assets/a.js"];');
    expect(serviceWorkerSource('x"; evil()', [])).toContain('const VERSION = "x\\"; evil()";');
  });

  it('waits for the person before activating an update, and only serves its own origin', () => {
    expect(src).toContain("type === 'SKIP_WAITING'");
    expect(src).not.toMatch(/install[\s\S]*skipWaiting\(\)[\s\S]*activate/);
    expect(src).toContain('url.origin !== self.location.origin');
    expect(src).toContain("request.method !== 'GET'");
  });

  it('matches cached files by URL, ignoring Vary (module scripts carry CORS headers)', () => {
    expect(src).toContain('ignoreVary: true');
    expect(src).toContain('caches.match(request.url, options)');
  });

  it('is valid JavaScript (compiled, not run)', () => {
    expect(() => new Script(src)).not.toThrow();
  });
});

/* ---------- The generated worker, run against fake caches and network (SEC-3) ---------- */

const SCOPE = 'https://example.test/mindspace/';
const at = (path: string) => new URL(path, SCOPE).href;
const shell = (script: string) =>
  `<html><head><script type="module" src="/mindspace/${script}"></script>` +
  `<link rel="manifest" href="/mindspace/manifest.webmanifest"></head></html>`;

type Listener = (event: Record<string, unknown>) => void;
interface FakeResponse {
  ok: boolean;
  status: number;
  body: string;
}

function makeWorker(
  assets: string[],
  network: (url: string) => FakeResponse | null,
  version = 'v2',
) {
  const listeners = new Map<string, Listener>();
  const stores = new Map<string, Map<string, Response>>();
  const requests: { url: string; cache: string | undefined }[] = [];
  const respond = (url: string): Response => {
    const r = network(url);
    if (!r) throw new TypeError('Failed to fetch');
    return new Response(r.body, { status: r.status });
  };
  const store = (name: string) => {
    let map = stores.get(name);
    if (!map) {
      map = new Map();
      stores.set(name, map);
    }
    return map;
  };
  const caches = {
    open: (name: string) => {
      const map = store(name);
      return Promise.resolve({
        put: (url: string, response: Response) => {
          map.set(url, response);
          return Promise.resolve();
        },
        keys: () => Promise.resolve([...map.keys()].map((url) => ({ url }))),
      });
    },
    keys: () => Promise.resolve([...stores.keys()]),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
    match: (url: string, options: { cacheName: string }) =>
      Promise.resolve(stores.get(options.cacheName)?.get(url)?.clone()),
  };
  class FakeRequest {
    constructor(
      readonly url: string,
      readonly init?: { cache?: string },
    ) {}
  }
  const context = {
    self: {
      registration: { scope: SCOPE },
      location: { origin: new URL(SCOPE).origin },
      addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
      clients: { claim: () => Promise.resolve() },
      skipWaiting: () => undefined,
    },
    caches,
    fetch: (request: string | FakeRequest) => {
      const url = typeof request === 'string' ? request : request.url;
      requests.push({ url, cache: typeof request === 'string' ? undefined : request.init?.cache });
      try {
        return Promise.resolve(respond(url));
      } catch (e) {
        return Promise.reject(e as Error);
      }
    },
    Request: FakeRequest,
    Response,
    URL,
  };
  new Script(serviceWorkerSource(version, assets)).runInNewContext(context);

  const fire = async (type: string, extra: Record<string, unknown> = {}) => {
    const pending: Promise<unknown>[] = [];
    listeners.get(type)?.({
      ...extra,
      waitUntil: (p: Promise<unknown>) => pending.push(p),
      respondWith: (p: Promise<unknown>) => pending.push(p),
    });
    return Promise.all(pending);
  };
  return {
    stores,
    requests,
    install: () => fire('install'),
    activate: () => fire('activate'),
    navigate: async (path = '') => {
      const [response] = await fire('fetch', {
        request: { method: 'GET', url: at(path), mode: 'navigate' },
      });
      return (response as Response).text();
    },
    /** Another app shares: the browser posts a form to the share target. */
    share: async (fields: Record<string, string>) => {
      const body = new FormData();
      for (const [name, value] of Object.entries(fields)) body.set(name, value);
      const [response] = await fire('fetch', {
        request: { method: 'POST', url: at('share'), formData: () => Promise.resolve(body) },
      });
      return response as Response;
    },
    post: (path: string) =>
      fire('fetch', { request: { method: 'POST', url: at(path), mode: 'navigate' } }),
    takeShared: async () => {
      let answer: unknown;
      await fire('message', {
        data: { type: 'TAKE_SHARED' },
        ports: [
          {
            postMessage: (value: unknown) => {
              answer = value;
            },
          },
        ],
      });
      return answer;
    },
  };
}

describe('generated service worker', () => {
  const assets = ['assets/app-v2.js', 'index.html', 'manifest.webmanifest'];
  const files: Record<string, string> = {
    'assets/app-v2.js': 'js',
    'index.html': shell('assets/app-v2.js'),
    'manifest.webmanifest': '{}',
  };
  const fromBuild = (url: string): FakeResponse | null => {
    // The host serves index.html for the scope URL itself.
    const path = url.slice(SCOPE.length).split('#')[0] || 'index.html';
    const body = files[path];
    return body === undefined
      ? { ok: false, status: 404, body: '' }
      : { ok: true, status: 200, body };
  };

  it('precaches every file past the HTTP cache', async () => {
    const sw = makeWorker(assets, fromBuild);
    await sw.install();
    expect(sw.requests.map((r) => r.url).sort()).toEqual(assets.map(at).sort());
    expect(sw.requests.every((r) => r.cache === 'reload')).toBe(true);
    expect([...(sw.stores.get('mindspace-v2')?.keys() ?? [])].sort()).toEqual(
      assets.map(at).sort(),
    );
  });

  it('fails the install and stores nothing when any file is missing', async () => {
    const sw = makeWorker(assets, (url) =>
      url.endsWith('manifest.webmanifest') ? { ok: false, status: 404, body: '' } : fromBuild(url),
    );
    await expect(sw.install()).rejects.toThrow(/Precache failed/);
    expect(sw.stores.has('mindspace-v2')).toBe(false);
  });

  it('refuses a stale index.html that refers to an older build', async () => {
    // The scenario in SEC-3: index.html from the previous deploy, assets from this one.
    const sw = makeWorker(assets, (url) =>
      url === at('index.html')
        ? { ok: true, status: 200, body: shell('assets/app-v1.js') }
        : fromBuild(url),
    );
    await expect(sw.install()).rejects.toThrow(/Stale app shell/);
    expect(sw.stores.has('mindspace-v2')).toBe(false);
  });

  it('serves the cached shell offline once the whole version is cached', async () => {
    let online = true;
    const sw = makeWorker(assets, (url) => (online ? fromBuild(url) : null));
    await sw.install();
    await sw.activate();
    online = false;
    expect(await sw.navigate('#help')).toBe(files['index.html']);
  });

  it('goes to the network for navigations while the cache is incomplete', async () => {
    const sw = makeWorker(assets, fromBuild);
    await sw.install();
    sw.stores.get('mindspace-v2')?.delete(at('assets/app-v2.js')); // evicted
    sw.requests.length = 0;
    expect(await sw.navigate()).toBe(files['index.html']);
    expect(sw.requests.map((r) => r.url)).toEqual([at('')]);
  });

  it('never sends shared words to the host, even when the cache is incomplete', async () => {
    const sw = makeWorker(assets, fromBuild);
    await sw.install();
    sw.stores.get('mindspace-v2')?.delete(at('assets/app-v2.js')); // evicted
    sw.requests.length = 0;
    expect(await sw.navigate('?title=Note&text=a%20private%20worry')).toBe(files['index.html']);
    expect(sw.requests.map((r) => r.url)).toEqual([at('')]);
  });

  it('answers a share itself: words go to the page once, and never to the network or a cache', async () => {
    const sw = makeWorker(assets, fromBuild);
    await sw.install();
    sw.requests.length = 0;
    const response = await sw.share({ title: 'Note', text: 'a private worry', other: 'x' });
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(at('?capture=shared'));
    expect(sw.requests).toEqual([]);
    const cached = [...sw.stores.values()].flatMap((m) => [...m.keys()]);
    expect(cached.join(' ')).not.toContain('share');
    expect(await sw.takeShared()).toEqual({ title: 'Note', text: 'a private worry', url: '' });
    expect(await sw.takeShared()).toBeNull();
  });

  it('leaves every other POST alone', async () => {
    const sw = makeWorker(assets, fromBuild);
    expect(await sw.post('')).toEqual([]);
    expect(await sw.post('share/else')).toEqual([]);
  });

  it('falls back to the cached shell when the cache is incomplete and the network is down', async () => {
    let online = true;
    const sw = makeWorker(assets, (url) => (online ? fromBuild(url) : null));
    await sw.install();
    sw.stores.get('mindspace-v2')?.delete(at('assets/app-v2.js'));
    online = false;
    expect(await sw.navigate()).toBe(files['index.html']);
  });

  it('keeps the previous version when the new one fails to install', async () => {
    const old = makeWorker(assets, fromBuild, 'v1');
    await old.install();
    const next = makeWorker(assets, () => null, 'v2');
    // Same browser: the new worker sees the old cache.
    for (const [name, map] of old.stores) next.stores.set(name, map);
    await expect(next.install()).rejects.toThrow();
    expect([...next.stores.keys()]).toEqual(['mindspace-v1']);
  });
});

describe('app shell references', () => {
  const html = shell('assets/a.js').replace(
    '</head>',
    '<link rel="icon" href="https://other.test/x.png"></head>',
  );

  it('lists same-origin files the shell refers to', () => {
    expect(shellReferences(html, at('index.html'))).toEqual([
      at('assets/a.js'),
      at('manifest.webmanifest'),
    ]);
  });

  it('fails the build when the shell refers to a file that is not precached', () => {
    expect(() => {
      assertShellComplete(html, '/mindspace/', ['assets/a.js', 'manifest.webmanifest']);
    }).not.toThrow();
    expect(() => {
      assertShellComplete(html, '/mindspace/', ['manifest.webmanifest']);
    }).toThrow(/assets\/a\.js/);
  });
});
