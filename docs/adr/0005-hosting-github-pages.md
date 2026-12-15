# 0005: Host on GitHub Pages for now

Date: 2026-12-15 · Status: Accepted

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
- Before public launch, move to a free host that supports headers (e.g. Cloudflare Pages with a
  `_headers` file) and record that in a new ADR. Tracked in the threat model as G-01.
