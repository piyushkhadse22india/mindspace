# 0015: Ready for an origin of its own, with real security headers

Date: 2026-12-25 · Status: Accepted; the move itself is an owner action

## Context

GitHub Pages serves Mindspace at `<account>.github.io/mindspace/`. That leaves two gaps in the threat
model: the origin is shared with every other Pages site on the account (G-05), and Pages can't send
HTTP headers (G-01). ADR 0005 asked for a move to a free host before public launch.

## Decision

The same code builds for both places:

- `MINDSPACE_BASE` sets the path. Unset, it is `/mindspace/`, as on GitHub Pages. For an origin of its
  own it is `/`.
- With base `/`, the build writes a `_headers` file (`src/pwa/hostHeaders.ts`): the Content Security
  Policy the page already carries, plus `frame-ancestors 'none'`, HSTS, `nosniff`, no referrer,
  same-origin opener and resource policies, and a Permissions Policy that allows only the microphone.
  The offline worker never caches or serves this file.

Recommended host: **Cloudflare Pages**, free, on its own `*.pages.dev` address. Settings:

| Setting          | Value               |
| ---------------- | ------------------- |
| Build command    | `npm run build`     |
| Output directory | `dist`              |
| Environment      | `MINDSPACE_BASE=/`  |
| Node version     | `NODE_VERSION` = 22 |

## Consequences

- **Data doesn't move by itself.** What is stored belongs to the old address. Anyone who used the old
  one makes a backup there and restores it on the new one. So the move should come before public
  launch, and before testers fill the app with things they care about.
- Creating the Cloudflare account and connecting the repository are the owner's to do. Until then
  GitHub Pages stays live and nothing changes for anyone.
- After the move: check the headers on the live address, mark G-01 and G-05 closed, and replace the
  old site with a page that explains how to move.
