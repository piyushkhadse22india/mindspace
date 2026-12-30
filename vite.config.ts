import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';
import { offlinePlugin } from './src/pwa/buildPlugin';
import { hostHeadersPlugin } from './src/pwa/hostHeaders';

/**
 * Content Security Policy for the built app.
 *
 * Mindspace makes no network requests of its own and loads nothing from other sites,
 * so everything is locked to 'self'. GitHub Pages cannot send HTTP headers, so the
 * policy ships as a <meta> tag; directives that only work as headers
 * (frame-ancestors, report-to) are listed in docs/security/threat-model.md as a
 * gap to close when hosting moves to a platform with header support.
 *
 * It is added at build time only: the dev server needs inline scripts for hot reload.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
  // Text can never become HTML or script (SEC-16). The one policy is for the offline worker's address.
  "require-trusted-types-for 'script'",
  'trusted-types mindspace-worker',
  // Safari's engine applies this to http://localhost too, where the browser tests run.
  ...(process.env.PW_ENGINE === 'webkit' ? [] : ['upgrade-insecure-requests']),
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'mindspace-csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

/**
 * Nothing is drawn until the start script has run (blocking="render"): it sets light or dark, and
 * without this a light page opens dark for a frame (PRD R27). The page is empty until then anyway,
 * and browsers that don't know the attribute ignore it.
 */
function drawAfterStart(): Plugin {
  const start = '<script type="module" ';
  return {
    name: 'mindspace-draw-after-start',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!html.includes(start)) throw new Error('No start script in index.html');
        return html.replace(start, `${start}blocking="render" `);
      },
    },
  };
}

export default defineConfig({
  // GitHub Pages serves the project at /mindspace/; dev and preview use the same path. On an origin
  // of its own, build with MINDSPACE_BASE=/ (ADR 0015).
  base: process.env.MINDSPACE_BASE ?? '/mindspace/',
  plugins: [
    react(),
    contentSecurityPolicy(),
    drawAfterStart(),
    offlinePlugin(),
    hostHeadersPlugin(CONTENT_SECURITY_POLICY),
  ],
  build: {
    sourcemap: false,
    target: 'es2022',
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
