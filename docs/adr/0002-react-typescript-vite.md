# 0002: React, strict TypeScript and Vite

Date: 2026-12-15 · Status: Accepted

## Context

The app will grow to many screens with shared state. It must be maintainable by one person now and
by contributors later.

## Decision

React for UI, TypeScript with `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`,
Vite for builds. Dependencies are pinned to exact versions.

## Consequences

- Large ecosystem and hiring pool; type errors caught before runtime.
- React adds ~60 KB gzipped; acceptable for an installable app that caches itself.
- Strict typing slows the first draft of some code; worth it for a privacy-sensitive app.
