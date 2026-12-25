import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY } from '../../vite.config';
import { precacheList } from './buildPlugin';
import { HEADERS_FILE, hostHeaders, hostHeadersPlugin } from './hostHeaders';

const file = hostHeaders(CONTENT_SECURITY_POLICY);

/** What the plugin writes for a build at this path. */
function emitted(base: string): string[] {
  const plugin = hostHeadersPlugin(CONTENT_SECURITY_POLICY);
  const files: string[] = [];
  (plugin.configResolved as (c: unknown) => void)({ base });
  (plugin.generateBundle as (this: unknown) => void).call({
    emitFile: (f: { fileName: string }) => files.push(f.fileName),
  });
  return files;
}

describe('host headers (G-01, ADR 0015)', () => {
  it('sends the page’s own policy, and refuses to be framed', () => {
    expect(file).toContain(
      `Content-Security-Policy: ${CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
    );
    expect(file).toContain('X-Frame-Options: DENY');
  });

  it('allows the microphone here only, and nothing else that listens or looks', () => {
    expect(file).toMatch(/Permissions-Policy: microphone=\(self\), camera=\(\), geolocation=\(\)/);
  });

  it('never lets the offline worker go stale', () => {
    expect(file).toMatch(/\n\/sw\.js\n {2}Cache-Control: no-cache\n/);
  });

  it('fits the host’s limit of 2,000 characters a line', () => {
    expect(Math.max(...file.split('\n').map((l) => l.length))).toBeLessThan(2000);
  });

  it('is written only when the app has the origin to itself', () => {
    expect(emitted('/')).toEqual([HEADERS_FILE]);
    expect(emitted('/mindspace/')).toEqual([]);
  });

  it('is never precached: the host doesn’t serve it, so the offline install would fail', () => {
    expect(precacheList(['index.html', HEADERS_FILE])).toEqual(['index.html']);
  });
});
