/**
 * Build-time plugin for install and offline (ADR 0010). Runs in Node during `vite build`:
 * emits the web app manifest, links it from index.html, and writes a versioned service
 * worker that precaches every file in the build. No runtime dependency is added.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { CAPTURE_FLAG, CAPTURE_SHARED, SHARE_PATH } from '../domain/capture';
import { MAX_DUMP_LENGTH } from '../domain/dump';
import { HEADERS_FILE } from './hostHeaders';

export const SW_FILE = 'sw.js';
export const MANIFEST_FILE = 'manifest.webmanifest';

/**
 * Colours match the Direction D night background (--bg in src/styles/global.css), so the splash
 * and status bar don't flash light (QA-14).
 *
 * Quick capture (ADR 0013): a "Put something down" shortcut opens Unload with the cursor in the
 * box, and a text-only GET share target puts shared words into the Unload draft (never saved
 * until the person presses Put it down). Both land on the start URL, which the worker serves.
 */
export function webManifest(base: string) {
  return {
    name: 'Mindspace',
    short_name: 'Mindspace',
    description: 'A calm place to put down what’s on your mind.',
    id: base,
    start_url: base,
    scope: base,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0f2233',
    theme_color: '#0f2233',
    lang: 'en',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Put something down',
        short_name: 'Put down',
        description: 'Open Mindspace ready to write.',
        url: `${base}?${CAPTURE_FLAG}=1`,
        icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
    // Posted, never in the address: the worker answers it, so the words stay on the device
    // (ADR 0013). Text only: no files.
    share_target: {
      action: `${base}${SHARE_PATH}`,
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url' },
    },
  };
}

/** All files under dir, as forward-slash paths relative to it, sorted. */
export async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();
}

/** Files the worker precaches: everything except itself, source maps and the host's own settings. */
export function precacheList(files: readonly string[]): string[] {
  return files.filter((f) => f !== SW_FILE && f !== HEADERS_FILE && !f.endsWith('.map'));
}

/** A version that changes whenever any precached file's content changes. */
export function buildVersion(contents: readonly { path: string; data: Uint8Array }[]): string {
  const hash = createHash('sha256');
  for (const { path, data } of contents) hash.update(path).update('\0').update(data);
  return hash.digest('hex').slice(0, 16);
}

/**
 * Same-origin URLs an index.html refers to through src="…" or href="…". The worker refuses a shell
 * that refers to a file it didn't precache (a stale index.html from an older build), and the build
 * fails if the fresh shell does, so the two can never disagree.
 */
export const SHELL_REFERENCE = /\s(?:src|href)="([^"]+)"/g;

export function shellReferences(html: string, shellUrl: string): string[] {
  const base = new URL(shellUrl);
  const refs: string[] = [];
  for (const match of html.matchAll(SHELL_REFERENCE)) {
    const url = new URL(match[1] ?? '', base);
    if (url.origin === base.origin) refs.push(url.origin + url.pathname);
  }
  return refs;
}

/**
 * The worker: cache-first for the app's own files, the cached app shell for navigations,
 * and an update that waits until the person chooses Reload (never mid-unload).
 *
 * Install is all-or-nothing (SEC-3): every file is fetched past the HTTP cache (`cache: 'reload'`),
 * every response must be ok, and the shell must refer only to files in this build. If anything is
 * missing the install fails, the new cache is deleted and the current version keeps running.
 * Navigations fall back to the network whenever the cache isn't complete, so a missing file can
 * never leave a blank screen (Help now included).
 */
export function serviceWorkerSource(version: string, assets: readonly string[]): string {
  return `/* Mindspace service worker, generated at build time. Do not edit. */
const VERSION = ${JSON.stringify(version)};
const CACHE = 'mindspace-' + VERSION;
const ASSETS = ${JSON.stringify(assets)};
const scope = self.registration.scope;
const toUrl = (path) => new URL(path, scope).href;
const SHELL = toUrl('index.html');
const ASSET_URLS = new Set(ASSETS.map(toUrl));
const SHELL_REFERENCE = ${SHELL_REFERENCE.toString()};

/** Fetches one file past the browser's HTTP cache; anything but a fresh 200 fails the install. */
async function fetchFresh(url) {
  const response = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
  if (!response.ok || response.type === 'opaque') throw new Error('Precache failed: ' + url);
  // A redirected response can't answer a navigation; store a clean copy of it instead.
  if (!response.redirected) return response;
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/** The shell must refer only to files of this build (catches a stale index.html from any cache). */
async function checkShell(response) {
  const html = await response.clone().text();
  for (const match of html.matchAll(SHELL_REFERENCE)) {
    const url = new URL(match[1], SHELL);
    if (url.origin !== self.location.origin || !url.href.startsWith(scope)) continue;
    if (!ASSET_URLS.has(url.origin + url.pathname)) throw new Error('Stale app shell: ' + url.href);
  }
}

async function precache() {
  const responses = await Promise.all(
    [...ASSET_URLS].map(async (url) => [url, await fetchFresh(url)]),
  );
  for (const [url, response] of responses) if (url === SHELL) await checkShell(response);
  // Nothing is stored until every file has arrived: a partial set never becomes the cache.
  const cache = await caches.open(CACHE);
  await Promise.all(responses.map(([url, response]) => cache.put(url, response)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precache().catch(async (error) => {
      await caches.delete(CACHE);
      throw error;
    }),
  );
});

/** True once every file of this version is in the cache (remembered; checked again if not). */
let complete = false;
async function cacheComplete() {
  if (complete) return true;
  const cache = await caches.open(CACHE);
  const keys = new Set((await cache.keys()).map((request) => request.url));
  complete = [...ASSET_URLS].every((url) => keys.has(url));
  return complete;
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('mindspace-') && k !== CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') self.skipWaiting();
  if (type === 'TAKE_SHARED' && event.ports[0]) {
    event.ports[0].postMessage(shared);
    shared = null;
  }
});

/**
 * Words shared from another app (ADR 0013). Kept in this worker's memory until the page takes
 * them, a moment later: never in an address, a cache or a database, and never sent anywhere.
 */
const SHARE_URL = toUrl(${JSON.stringify(SHARE_PATH)});
const MAX_SHARED = ${MAX_DUMP_LENGTH + 1};
let shared = null;
async function receiveShare(request) {
  shared = null;
  try {
    const form = await request.formData();
    const read = (name) => {
      const value = form.get(name);
      return typeof value === 'string' ? value.slice(0, MAX_SHARED) : '';
    };
    shared = { title: read('title'), text: read('text'), url: read('url') };
  } catch {
    // Unreadable: the page says that nothing arrived.
  }
  return Response.redirect(toUrl(${JSON.stringify(`./?${CAPTURE_FLAG}=${CAPTURE_SHARED}`)}), 303);
}

/**
 * The cached shell only when the whole version is cached; otherwise the network, then the shell.
 * The query is left out: older installs may still put shared words there (ADR 0013). The page
 * still sees the full address, because a navigation keeps the URL it asked for.
 */
async function navigate(request, options) {
  const shell = await caches.match(SHELL, options);
  if (shell && (await cacheComplete())) return shell;
  const url = new URL(request.url);
  try {
    return await fetch(url.search ? url.origin + url.pathname : request);
  } catch (error) {
    if (shell) return shell;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method === 'POST' && request.url === SHARE_URL) {
    event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  // Files are identical per URL, so ignore Vary: module scripts are requested with CORS
  // headers that the plain precache requests didn't have.
  const options = { cacheName: CACHE, ignoreVary: true };
  event.respondWith(
    request.mode === 'navigate'
      ? navigate(request, options)
      : caches.match(request.url, options).then((cached) => cached || fetch(request)),
  );
});
`;
}

/** Fails the build if index.html refers to a same-origin file under the base that isn't precached. */
export function assertShellComplete(html: string, base: string, assets: readonly string[]): void {
  const origin = 'https://mindspace.invalid';
  const scope = new URL(base, origin).href;
  const known = new Set(assets.map((path) => new URL(path, scope).href));
  const missing = shellReferences(html, new URL('index.html', scope).href).filter(
    (url) => url.startsWith(scope) && !known.has(url),
  );
  if (missing.length > 0) {
    throw new Error(
      `index.html refers to files the service worker won't precache: ${missing.join(', ')}`,
    );
  }
}

export function offlinePlugin(): Plugin {
  let config: ResolvedConfig | undefined;
  return {
    name: 'mindspace-offline',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: MANIFEST_FILE,
        source: `${JSON.stringify(webManifest(config?.base ?? '/'), null, 2)}\n`,
      });
    },
    transformIndexHtml() {
      return [
        {
          tag: 'link',
          attrs: { rel: 'manifest', href: `${config?.base ?? '/'}${MANIFEST_FILE}` },
          injectTo: 'head',
        },
      ];
    },
    // After everything (public files included) is written, so the worker sees the final build.
    async closeBundle() {
      if (!config) return;
      const outDir = resolve(config.root, config.build.outDir);
      const assets = precacheList(await listFiles(outDir));
      assertShellComplete(await readFile(join(outDir, 'index.html'), 'utf8'), config.base, assets);
      const contents = await Promise.all(
        assets.map(async (path) => ({ path, data: await readFile(join(outDir, path)) })),
      );
      await writeFile(join(outDir, SW_FILE), serviceWorkerSource(buildVersion(contents), assets));
    },
  };
}
