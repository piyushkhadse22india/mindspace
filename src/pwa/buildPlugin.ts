/**
 * Build-time plugin for install and offline (ADR 0010). Runs in Node during `vite build`:
 * emits the web app manifest, links it from index.html, and writes a versioned service
 * worker that precaches every file in the build. No runtime dependency is added.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

export const SW_FILE = 'sw.js';
export const MANIFEST_FILE = 'manifest.webmanifest';

/** Colours match the light theme tokens in src/styles/global.css. */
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
    background_color: '#f6f5fb',
    theme_color: '#1b1e3a',
    lang: 'en',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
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

/** Files the worker precaches: everything except itself and source maps. */
export function precacheList(files: readonly string[]): string[] {
  return files.filter((f) => f !== SW_FILE && !f.endsWith('.map'));
}

/** A version that changes whenever any precached file's content changes. */
export function buildVersion(contents: readonly { path: string; data: Uint8Array }[]): string {
  const hash = createHash('sha256');
  for (const { path, data } of contents) hash.update(path).update('\0').update(data);
  return hash.digest('hex').slice(0, 16);
}

/**
 * The worker: cache-first for the app's own files, the cached app shell for navigations,
 * and an update that waits until the person chooses Reload (never mid-unload).
 */
export function serviceWorkerSource(version: string, assets: readonly string[]): string {
  return `/* Mindspace service worker, generated at build time. Do not edit. */
const VERSION = ${JSON.stringify(version)};
const CACHE = 'mindspace-' + VERSION;
const ASSETS = ${JSON.stringify(assets)};
const scope = self.registration.scope;
const toUrl = (path) => new URL(path, scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map(toUrl))));
});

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
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  // Files are identical per URL, so ignore Vary: module scripts are requested with CORS
  // headers that the plain precache requests didn't have.
  const options = { cacheName: CACHE, ignoreVary: true };
  const fromCache =
    request.mode === 'navigate'
      ? caches.match(toUrl('index.html'), options)
      : caches.match(request.url, options);
  event.respondWith(fromCache.then((cached) => cached || fetch(request)));
});
`;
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
      const contents = await Promise.all(
        assets.map(async (path) => ({ path, data: await readFile(join(outDir, path)) })),
      );
      await writeFile(join(outDir, SW_FILE), serviceWorkerSource(buildVersion(contents), assets));
    },
  };
}
