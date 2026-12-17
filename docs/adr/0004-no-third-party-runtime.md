# 0004: No third-party code or requests at runtime; strict CSP

Date: 2026-12-15 · Status: Accepted · "System fonts only" superseded by [0011](0011-self-hosted-font.md)
(Nunito is self-hosted and served from our own origin; no remote fonts)

## Context

Analytics SDKs, CDNs and web fonts leak usage data (IP address, timing) and widen the attack
surface. Mental health apps have repeatedly been found sharing data with third parties.

## Decision

The built app loads only its own files and contacts no other server. No analytics, crash reporting,
CDNs or remote fonts (system fonts only). A Content Security Policy with `default-src 'none'` and
`script-src 'self'` enforces it. ESLint bans `dangerouslySetInnerHTML`, `innerHTML` writes and
`eval`. An end-to-end test fails if the app makes any external request.

## Consequences

- No usage analytics: product evidence comes from moderated tests and opt-in, on-device signals.
- Future integrations (opt-in AI) must add one specific origin to `connect-src`, recorded in a new ADR.
