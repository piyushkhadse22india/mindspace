import type { Plugin, ResolvedConfig } from 'vite';

/** Read by Cloudflare Pages (and hosts that copied its format); never served as a page. */
export const HEADERS_FILE = '_headers';

/**
 * What only a real HTTP header can do (threat model G-01, ADR 0015). The policy itself is the one
 * the page already carries in its <meta> tag, plus `frame-ancestors`, which a meta tag can't set.
 */
export function hostHeaders(contentSecurityPolicy: string): string {
  const everywhere: Record<string, string> = {
    'Content-Security-Policy': `${contentSecurityPolicy}; frame-ancestors 'none'`,
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    // The microphone is for speaking a thought (ADR 0006); everything else stays off.
    'Permissions-Policy':
      'microphone=(self), camera=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  };
  const rule = (path: string, headers: Record<string, string>) =>
    [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n');
  return `${[
    rule('/*', everywhere),
    // A new version must be found on the next visit, never held back by a cache.
    rule('/sw.js', { 'Cache-Control': 'no-cache' }),
  ].join('\n\n')}\n`;
}

/**
 * Writes the headers file only when the app has a whole origin to itself (base "/"). GitHub Pages
 * serves it under a path and can't send headers, so there the file would do nothing.
 */
export function hostHeadersPlugin(contentSecurityPolicy: string): Plugin {
  let config: ResolvedConfig | undefined;
  return {
    name: 'mindspace-host-headers',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    generateBundle() {
      if (config?.base !== '/') return;
      this.emitFile({
        type: 'asset',
        fileName: HEADERS_FILE,
        source: hostHeaders(contentSecurityPolicy),
      });
    },
  };
}
