# 0010: A small generated service worker for install and offline

Date: 2026-12-16 · Status: Accepted · Install and navigation amended by [0012](0012-release-review-hardening.md); manifest shortcut and share target added by [0013](0013-quick-capture.md)

## Context

R14 asks for an installable app that works with no network after the first visit. The usual choice
is `vite-plugin-pwa` (Workbox), which brings `workbox-build` and dozens of transitive build
dependencies. Mindspace's needs are small: precache one HTML file, one script, one stylesheet and a
few static files. ADR 0004 asks us to keep the dependency tree small.

## Decision

A build plugin in `src/pwa/buildPlugin.ts`, wired in `vite.config.ts`, that:

- emits `manifest.webmanifest` (start URL and scope `/mindspace/`, standalone, theme colours) and
  links it from `index.html`;
- after the build is written, lists every output file and writes `sw.js` with that list and a
  version hashed from the files' contents.

The worker serves its own origin's GET requests cache-first, and navigations from the cached
`index.html`. It ignores `Vary` when matching, because module scripts are requested with CORS headers
the precache requests didn't have and our files are identical per URL. Old caches are deleted on
activation.

Updates never apply on their own: a new worker waits, the app shows "A new version of Mindspace is
ready" with **Reload**, and only that tap activates it (someone may be mid-unload). Registration
lives in `src/pwa/registerServiceWorker.ts`, imported by `main.tsx` in production builds only, so no
inline script is needed and the CSP is unchanged.

## Consequences

- No new dependencies; the worker is about 40 lines and fully covered by tests, including a browser
  test that reloads offline and saves an unload.
- Cache-first means a new version is seen one visit later, after the person taps Reload. That
  trade-off favours reliability on poor connections.
- If we later need runtime caching of other origins or background sync, revisit Workbox.
