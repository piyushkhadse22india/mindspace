# 0011: Self-hosted Nunito for Direction D

Date: 2026-12-16 · Status: Accepted

## Context

Direction D (`docs/design/direction-d.md`) needs a rounded, friendly typeface to match the companion.
System fonts can't give a consistent look across Android and iPhone. Loading a font from Google Fonts
would send a request, with the visitor's IP address, to a third party on every visit. That breaks
ADR 0004 and would need the CSP's `font-src` loosened.

## Decision

Use Nunito as a variable font from the `@fontsource-variable/nunito` npm package (SIL Open Font
Licence). It's imported in `src/main.tsx`, so Vite bundles the woff2 files into our own build and
they are served from our origin. The CSP stays `font-src 'self'`. Each file covers one script
(`unicode-range`), so a browser downloads only what a page uses. System fonts remain the fallback,
covering Devanagari among others.

## Consequences

- No third-party request, and the CSP is unchanged. The offline service worker precaches the font
  files with the rest of the build (about 200 KB in all).
- One more dependency. It is a static asset package with no runtime code, and Dependabot tracks it.
