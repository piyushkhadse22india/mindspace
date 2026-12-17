# 0008: Encrypted backup files with Web Crypto (PBKDF2 + AES-GCM)

Date: 2026-12-16 · Status: Accepted · Restore validation amended by [0012](0012-release-review-hardening.md)

## Context

Data lives only in the browser (ADR 0003), so people need a way to keep it safe from storage
eviction and to move it to a new phone. A backup file may end up in cloud drives, email or chat, and
it holds people's most private thoughts.

## Decision

Backups are always encrypted with a passphrase the person chooses. The key is derived with PBKDF2
(HMAC-SHA-256, 600,000 iterations, the OWASP Password Storage Cheat Sheet figure, random 16-byte
salt) and the data is encrypted with AES-256-GCM (random 12-byte IV). The file header is
authenticated as additional data. All of it uses the browser's built-in Web Crypto API.

Argon2id is OWASP's first choice, but the browser has no native implementation; a WebAssembly build
would add a dependency and require `'wasm-unsafe-eval'` in our CSP. We prefer no new runtime code.

Restore merges: it only adds entries that aren't already present, so a mistaken restore can't
destroy data.

## Consequences

- Backups are safe to store anywhere, provided the passphrase is strong; we require 10+ characters
  and say so.
- A forgotten passphrase means a lost backup. The screen says this plainly (hazard H-15).
- Revisit Argon2id if browsers ship it natively.
