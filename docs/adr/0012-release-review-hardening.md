# 0012: Security hardening from the release review (lock, backup, offline)

Date: 2026-12-17 · Status: Accepted · Amends 0008, 0009 and 0010

## Context

A pre-release security review (findings SEC-1 to SEC-18) found no critical issues, but several
places where the app lock, backup restore and offline worker behaved worse than ADRs 0008–0010
describe: a stale offline shell could blank the app, Help now included (SEC-3); lock state was
per tab, so a race between tabs could leave text unreadable for good or plain at rest (SEC-6,
SEC-7); the wrong-passcode pause reset on reload and didn't cover Change passcode or Turn off
(SEC-8); restore trusted duplicate ids and skipped text normalisation (SEC-10, SEC-11); and a
damaged lock record left the app unable to save without saying why (SEC-14). ADRs are not edited
after acceptance, so the changes are recorded here.

## Decision

**App lock (amends 0009).**

- **Several tabs.** Lock now, Turn on, Turn off and Erase everything are announced on a
  `BroadcastChannel('mindspace-lock')`. Other tabs forget their key and show the matching state.
  The key is never sent: a tab that wants in unlocks itself. Auto-lock locks only its own tab
  (`lockThisTab`), so a tab coming back after a long time away doesn't lock one in use.
- **Write guard.** Sealing runs before a write transaction (Web Crypto can't run inside one), so
  another tab can turn the lock on or off in between. A Dexie middleware (`src/data/lockGuard.ts`)
  adds the settings store to every write transaction on a private table and checks the lock record
  there: while the lock is on, a changed private field must be sealed; while it is off, it must not
  be. A racing write fails with `LockChangedError` and nothing is written; the person retries.
  "Sealed" here means the exact `enc1:<16-char IV>:<ciphertext>` shape, so text a person types that
  merely starts with `enc1:` still saves with the lock off. Only changed values are checked, so old
  rows never block an unrelated update.
- **Turning on** writes the lock record first, then the sealed values, then sweeps once more after
  the key is set. A write that lands during Turn on is sealed before Turn on returns, instead of
  at the next unlock.
- **Wrong-passcode pause** (1 s after three misses, doubling to 30 s, no lockout) is stored in
  `settings.passcodeAttempts` and enforced in the data layer for unlock, Change passcode and Turn
  off (`PasscodePausedError`, `getPasscodePause`). It survives a reload and applies across tabs.
  Within a tab it uses the monotonic clock, and it is never longer than the delay even if the wall
  clock moves. It slows guessing in the app only. Someone who copies the browser's files guesses
  offline, and only PBKDF2 and the passcode's strength slow them down.
- **Damaged lock record.** If `settings.appLock` exists but can't be read (corrupted, or written by
  a newer version), the status is `locked` and `getLockProblem()` returns `damaged`. `unlock` throws
  `DamagedLockError`. Nothing private is shown or written in plain text, and the lock screen's
  erase option is the way forward.
- **Erase and the safety plan.** The lock screen's "Forgot your passcode?" erase keeps the safety
  plan (`eraseAfterForgottenPasscode`; `deleteEverything` keeps it by default only while locked). It
  is stored unencrypted by design, and someone locked out in distress must not lose their crisis
  contact. Your data → Delete everything removes it.
- **Fields left in the clear** (stated exactly, see SEC-5): timestamps, ids and positions;
  `dumps.source`, `dumps.status`, `dumps.lighter`; `thoughts.influence`, `timing`, `intensity`,
  `outcome`, `tookSuggestion`, `stepDone`, `plannedFor`, `feeling`, `breathed`, `respondedAt`; and
  every setting. The feeling word is a fixed label such as "anxious", not free text, but together
  with its time it can reveal how someone felt. We accept this for now and keep the list in the
  privacy notice.
- **Additional data binds the field name, not the record id** (SEC-15). Someone who can write to
  storage could swap a sealed value between two records of the same field. They could already
  delete or replace data, so binding the id isn't worth a migration.

**Backup restore (amends 0008).**

- A backup with two unloads that share an id is refused. Thoughts point at their unload by id, so
  they could otherwise attach to the wrong one. Thoughts whose unload isn't in the file are
  skipped, because a real export can contain such orphans.
- Restored unload, thought and step text goes through `normaliseDumpText`, like a normal save,
  and must still be non-empty and within the limits.
- `restoreBackupFile(file, passphrase)` checks `file.size` before reading the file. The text size
  is bounded without re-encoding. Key-derivation iterations in a file are capped at 2,000,000
  (Mindspace writes 600,000), so a crafted file can't make a phone spend a minute on one attempt.

**Offline worker (amends 0010).**

- Install is all or nothing. Every file is fetched with `cache: 'reload'`, past the browser's HTTP
  cache, and every response must be ok. The shell (`index.html`) may refer only to files of this
  build. If anything fails, the new cache is deleted and the current version keeps running.
- The build fails if `index.html` refers to a file the worker won't precache.
- Navigations use the cached shell only when every file of the version is cached. Otherwise they
  go to the network, and fall back to the cached shell only when offline. A missing file can no
  longer leave a blank screen, Help now included (hazard H-19).
- The manifest's splash and theme colours match the night background (`#0f2233`).

## Consequences

- No new dependencies, and the CSP is unchanged.
- A save that races with turning the lock on or off in another tab fails with a plain "couldn't
  save" message instead of storing the wrong form. In one tab this can't happen.
- The pause can't be cleared by reloading, but clearing the site's data clears it, along with
  everything else.
- Every write to a private table now also takes the settings store in its transaction. At
  Mindspace's scale this costs nothing measurable.
- Accepted for now (see the threat model): feeling labels and response metadata in the clear
  (SEC-5); plain text written before the lock was turned on, or deleted, can linger in the
  browser's files until it compacts them (SEC-9); exporting a backup while unlocked doesn't ask
  for the passcode again (SEC-12).
