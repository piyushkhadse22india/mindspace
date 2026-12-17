# 0005: Host on GitHub Pages for now

Date: 2026-12-15 · Status: Accepted · Risk note revised 2026-12-17 (see the threat model, G-05)

## Context

Hosting must be free and HTTPS. GitHub Pages is free, already where the code lives, and deploys from
GitHub Actions. It cannot send custom HTTP headers.

## Decision

Deploy to GitHub Pages at `/mindspace/`. Ship the CSP as a `<meta>` tag and `no-referrer` as a meta
referrer policy.

## Consequences

- Header-only protections are missing: `frame-ancestors` (clickjacking), `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`, CSP violation reporting. Risk is low while the app has no
  login or cross-site actions.
- _Revised 2026-12-17 (release review, SEC-1):_ the browser's boundary is the origin
  (`<account>.github.io`), not the `/mindspace/` path. Every other Pages site on the same account
  shares IndexedDB, Cache Storage and service workers with Mindspace. A script injected into any
  of them could read stored data or poison the offline cache. Mindspace needs its own origin
  before public launch (gap G-05), and until then no other Pages site should exist on the account.
- Before public launch, move to a free host that supports headers (e.g. Cloudflare Pages with a
  `_headers` file) and record that in a new ADR. Tracked in the threat model as G-01.
