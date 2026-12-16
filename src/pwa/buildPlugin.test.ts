import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  buildVersion,
  listFiles,
  precacheList,
  serviceWorkerSource,
  webManifest,
} from './buildPlugin';

describe('web app manifest', () => {
  it('is installable under the project path with standalone display and maskable icon', () => {
    const m = webManifest('/mindspace/');
    expect(m).toMatchObject({
      name: 'Mindspace',
      start_url: '/mindspace/',
      scope: '/mindspace/',
      display: 'standalone',
      background_color: '#f6f5fb',
      theme_color: '#1b1e3a',
    });
    expect(m.icons.map((i) => i.src)).toEqual([
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/maskable-512.png',
    ]);
    expect(m.icons.find((i) => 'purpose' in i)?.purpose).toBe('maskable');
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
    expect(src).toContain("event.data.type === 'SKIP_WAITING'");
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
