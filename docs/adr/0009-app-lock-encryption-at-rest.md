# 0009: App lock with encryption at rest (PBKDF2-wrapped data key, AES-GCM per field)

Date: 2026-12-16 · Status: Accepted · Amended by [0012](0012-release-review-hardening.md) (several tabs,
write guard, persisted pause, damaged record, safety plan on erase)

## Context

Until now anyone who could open the browser on an unlocked phone (a partner, parent or flatmate:
the most realistic threat in our threat model) could read every thought, and anyone who copied the
browser's storage could read it too (gap G-03). PRD requirement R15 asks for a passcode lock with
encryption at rest, still free and without a server.

## Decision

- **Optional, off by default.** Turned on in Your data with a passcode of at least 6 characters,
  typed twice. The screen says honestly that a 6-digit number can be guessed within minutes by
  someone who copies the browser's data to a powerful computer, and that four or more random words
  are far stronger.
- **Key hierarchy.** A random AES-256-GCM data key (DEK) encrypts the data. It is wrapped with a
  key-encryption key derived from the passcode with PBKDF2-HMAC-SHA-256, 600,000 iterations, random
  16-byte salt (same parameters as ADR 0008). Only the salt and the wrapped DEK are stored, in
  `settings.appLock`. After unwrapping, the DEK is non-extractable and kept in memory only; locking
  forgets it. Changing the passcode re-wraps the DEK; the data is not re-encrypted.
- **What is encrypted:** `dumps.text`, `drafts.text`, `thoughts.text`, `thoughts.step`, each with a
  fresh 12-byte IV and its field name as additional data (values can't be swapped between fields).
  Indexed fields (dates, ids, positions, outcomes, planned times) stay in the clear so the app can
  query them; they reveal timing and choices, not words.
- **Not encrypted:** the settings table, so the safety plan and night setting stay readable while
  locked. Help now never needs the passcode (hazard H-19).
- **Where:** sealing and opening happen in the repository layer (`src/data`), before and after
  IndexedDB transactions, because an IndexedDB transaction can't wait for Web Crypto. Turning the
  lock on seals a snapshot and writes only values that haven't changed since; anything written in
  between is sealed on the next unlock. Turning it off checks inside the write transaction that
  every sealed value was decrypted, and retries otherwise, so nothing is left unreadable.
- **Locking:** on every app start, from Lock now, and on return after more than 5 minutes hidden.
  Wrong passcodes get a plain message and, after three misses, a growing pause (1 s doubling to
  30 s). There is no lockout: someone in distress must never be shut out of their own app.
- **Forgotten passcode:** nothing can be recovered. "Erase everything and start over" after two
  confirmations; a backup file (ADR 0008) can then be restored with its own passphrase.

## Consequences

- Thoughts at rest are unreadable without the passcode, closing G-03 for people who turn it on.
- While unlocked, decrypted text exists in page memory; malware or a malicious browser extension on
  the device is out of scope.
- PBKDF2 is the only key-stretching function in Web Crypto; revisit Argon2id if browsers ship it.
- About 0.3–1 s of key derivation on each unlock on a mid-range phone, which also slows guessing
  through the UI.
