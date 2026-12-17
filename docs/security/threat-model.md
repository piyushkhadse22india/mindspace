# Threat model

Method: STRIDE for security, LINDDUN for privacy. Controls are mapped to the areas of the
[OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) that
apply to a client-only app. Review at every milestone and whenever data leaves the device.

Last reviewed: 2026-12-17 (pre-release security review, findings SEC-1 to SEC-18; ADR 0012)

## What we protect

| Asset                                            | Sensitivity                                                   | Where                      |
| ------------------------------------------------ | ------------------------------------------------------------- | -------------------------- |
| Dump text and drafts (people's private thoughts) | Very high: may reveal mental health, relationships, self-harm | IndexedDB on the device    |
| Thought cards and small steps                    | Very high: the same words, split up                           | IndexedDB                  |
| Sorting answers, outcomes, feeling words, times  | High: how someone felt and when (not encrypted, SEC-5)        | IndexedDB                  |
| Safety plan: trusted contact's name and phone    | High: someone else's number; must work in a crisis            | IndexedDB settings (clear) |
| App lock record (salt, wrapped data key)         | High: target for offline passcode guessing                    | IndexedDB settings         |
| Backup files                                     | Very high, but encrypted with the person's passphrase         | Wherever the person saves  |
| Voice consent record                             | Low                                                           | IndexedDB                  |
| The deployed app code and the offline cache      | High: tampering would reach every user and persist offline    | GitHub repo → GitHub Pages |

## Who might attack

- **Someone with the phone** (partner, parent, flatmate; possibly controlling or abusive). The most
  realistic threat: they may find it unlocked, or locked and try passcodes or tamper with what
  stays open while locked (Help now, the safety plan).
- **Someone who copies the browser's files** and guesses the passcode offline, or reads leftovers.
- **Another site on the same origin.** Every GitHub Pages site on the owner's account shares
  `<account>.github.io` with Mindspace (SEC-1).
- **A malicious dependency** pulled in through npm (supply-chain attack).
- **Someone who takes over the GitHub account** and ships altered code.
- **Script injection** (XSS) through text that is later rendered as HTML.
- **A network attacker** on public Wi-Fi.
- **Browser extensions** with access to all sites (out of our control; stated in the privacy notice).

## STRIDE

| Threat                 | Example                                                                                             | Controls in place                                                                                                                                                                                                                                                                                    | Gap / plan                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Spoofing               | Fake copy of the app phishing for thoughts                                                          | Single official URL in README                                                                                                                                                                                                                                                                        | Own domain (G-05)                                                                                                   |
| Tampering              | Altered build deployed                                                                              | Builds only in GitHub Actions from `main`; pinned dependencies with lockfile; Dependabot; CodeQL                                                                                                                                                                                                     | **Open:** `main` has no branch protection or ruleset (G-02, SEC-4); a launch blocker                                |
| Tampering              | Malicious npm package                                                                               | Exact versions, `npm ci`, `npm audit` in CI, small dependency tree                                                                                                                                                                                                                                   | SBOM as a build artefact (G-06)                                                                                     |
| Tampering, disclosure  | Script on another Pages site of the same account reads IndexedDB or poisons the offline cache       | None in the app: the origin is the browser's boundary                                                                                                                                                                                                                                                | **Open:** own origin before public launch; until then no other Pages site on the account (G-05, SEC-1)              |
| Tampering              | A stale or poisoned offline cache serves old or altered code                                        | Worker serves only its own origin and never caches network responses at runtime; install is all or nothing with `cache: 'reload'`, every response checked and the shell checked against the build; navigations fall back to the network while the cache is incomplete; updates need a tap (ADR 0012) | Per-file integrity hashes in the worker; header CSP for the worker script itself (G-01)                             |
| Tampering              | Someone holding the locked phone changes or removes the safety plan's contact (SEC-2)               | Help now and the plan stay readable and callable while locked; editing needs unlocking                                                                                                                                                                                                               | Show when the plan last changed                                                                                     |
| Tampering              | A crafted or damaged backup file                                                                    | Passphrase-authenticated encryption; strict field allow-list; duplicate ids refused; text normalised like a normal save; restore only adds (ADR 0008, 0012)                                                                                                                                          | —                                                                                                                   |
| Repudiation            | n/a: no accounts or shared data                                                                     | —                                                                                                                                                                                                                                                                                                    | —                                                                                                                   |
| Information disclosure | Someone reads thoughts on an unlocked phone                                                         | Optional app lock: passcode on every start and after 5 minutes away; private text encrypted at rest with AES-256-GCM under a PBKDF2-wrapped key (ADR 0009)                                                                                                                                           | People who don't turn it on; data is readable while unlocked; export doesn't re-ask the passcode (accepted, SEC-12) |
| Information disclosure | Someone tries passcodes in the app                                                                  | A growing pause after three misses (1 s doubling to 30 s), stored so a reload doesn't reset it, on unlock, Change passcode and Turn off (ADR 0012). It is a throttle in the app, not protection for copied files                                                                                     | No lockout by design (H-19)                                                                                         |
| Information disclosure | Someone copies the browser's storage and guesses the passcode offline                               | PBKDF2-SHA-256 600k with random salt; honest strength guidance; 6-character minimum                                                                                                                                                                                                                  | Short numeric passcodes remain guessable in minutes on a GPU; Argon2id when browsers support it                     |
| Information disclosure | Copied storage shows feeling words, answers, outcomes and times without the passcode (SEC-5)        | No free text in those fields; the privacy notice lists exactly what stays readable                                                                                                                                                                                                                   | Accepted for now; revisit sealing `thoughts.feeling`                                                                |
| Information disclosure | Copied storage holds plain text from before the lock was turned on, or deleted entries (SEC-9)      | Turning the lock on rewrites every private field sealed; the privacy notice advises turning the lock on before writing                                                                                                                                                                               | Accepted: browsers keep old copies until they compact their files; deletion isn't forensic                          |
| Information disclosure | Another open tab stays unlocked, or a write races with Turn on / Turn off in another tab (SEC-6, 7) | Lock changes are announced to every tab; a write guard inside each write transaction refuses plain text while locked and sealed text while unlocked (ADR 0012)                                                                                                                                       | —                                                                                                                   |
| Denial of service      | Lock screen keeps someone in crisis from help                                                       | Help now and the safety plan never need the passcode; no lockout, only a capped pause; the forgot-passcode erase keeps the safety plan                                                                                                                                                               | —                                                                                                                   |
| Denial of service      | A damaged lock record leaves the app unable to save (SEC-14)                                        | Treated as locked with a clear reason; nothing written in plain text; the erase option clears it                                                                                                                                                                                                     | —                                                                                                                   |
| Denial of service      | A broken offline shell blanks the app, Help now included (SEC-3)                                    | See the offline cache row; the build fails if the shell refers to a file that isn't precached                                                                                                                                                                                                        | A static Help now fallback page                                                                                     |
| Information disclosure | XSS steals stored thoughts                                                                          | React escapes text; lint bans HTML injection sinks and eval; CSP `script-src 'self'`, `default-src 'none'`                                                                                                                                                                                           | Header CSP (G-01); Trusted Types considered, needs a policy for the worker registration                             |
| Information disclosure | Data sent to third parties                                                                          | No third-party requests (ADR 0004), tested end to end; `no-referrer`                                                                                                                                                                                                                                 | —                                                                                                                   |
| Information disclosure | Network interception                                                                                | HTTPS only (GitHub Pages), `upgrade-insecure-requests`                                                                                                                                                                                                                                               | HSTS preload with own domain                                                                                        |
| Denial of service      | Huge input freezes the app                                                                          | 20,000-character limit in UI and data layer; a backup file's size is checked before it is read; backup key derivation capped at 2M iterations                                                                                                                                                        | —                                                                                                                   |
| Denial of service      | Browser evicts storage                                                                              | `navigator.storage.persist()` requested on first save; encrypted backup (ADR 0008)                                                                                                                                                                                                                   | —                                                                                                                   |
| Elevation of privilege | Clickjacking via framing                                                                            | Low impact (no privileged actions)                                                                                                                                                                                                                                                                   | `frame-ancestors 'none'` needs headers (G-01)                                                                       |

## LINDDUN (privacy)

| Threat                | Status                                                                                |
| --------------------- | ------------------------------------------------------------------------------------- |
| Linking / identifying | No accounts, IDs or analytics; nothing to link                                        |
| Detecting             | No network traffic from the app reveals usage                                         |
| Data disclosure       | Stays on device; voice audio goes to the browser vendor only after consent (ADR 0006) |
| Unawareness           | Plain-language privacy notice; voice notice names Google and Apple                    |
| Non-compliance        | See [privacy](../privacy/privacy.md) for DPDP Act position                            |

## Controls by ASVS area

| Area                                  | Implementation                                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Encoding and injection                | All user text rendered by React as text; no HTML sinks (lint-enforced); tests cover markup input                                         |
| Validation                            | `normaliseDumpText` normalises and limits input before storage, for normal saves and restored backups alike; control characters stripped |
| Web frontend security                 | CSP via meta, referrer policy, no inline scripts or styles, no source maps in production                                                 |
| Data protection                       | Local only; persistent storage requested; optional encryption at rest (ADR 0009, 0012)                                                   |
| Secure configuration and dependencies | Pinned versions, lockfile, `engine-strict`, Dependabot, `npm audit`, CodeQL                                                              |
| Error handling                        | Failures shown to the person in plain words without losing their text; no stack traces in UI                                             |

## Open gaps

| ID   | Gap                                                                 | Plan                                                                                                                           | Due                  |
| ---- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| G-01 | No HTTP security headers on GitHub Pages                            | Move hosting to a free host with headers (ADR 0005)                                                                            | Before public launch |
| G-02 | Branch protection not yet enabled (SEC-4: still open on 2026-12-17) | Ruleset on `main`: require a PR and the CI and CodeQL checks, block force-pushes and deletion; reviewers on `github-pages`     | Now (owner action)   |
| G-03 | ~~Data readable on an unlocked device~~                             | Closed by the optional app lock (ADR 0009) for people who turn it on                                                           | Done (M5)            |
| G-04 | Two-factor authentication on the owner's GitHub account             | Owner to confirm enabled                                                                                                       | Now (owner action)   |
| G-05 | Mindspace shares its origin with every Pages site on the account    | Own origin, e.g. free Cloudflare Pages (`*.pages.dev`), which also closes G-01; until then, no other Pages site on the account | Before public launch |
| G-06 | No SBOM                                                             | Generate one in the build as an artefact                                                                                       | Next round           |

## Accepted risks

Decided in the release review triage (2026-12-17). Revisit at every milestone.

| ID     | Risk                                                                                                         | Why accepted now                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| SEC-5  | Feeling words, sorting answers, outcomes, the "lighter" answer and all times stay readable while locked      | Fixed labels, no free text; listed exactly in the privacy notice; sealing them needs a migration           |
| SEC-9  | Plain text written before the lock was turned on, and deleted entries, can linger in the browser's files     | Outside the app's control; the privacy notice advises turning the lock on before writing                   |
| SEC-12 | Exporting a backup while unlocked doesn't ask for the passcode again                                         | The person is already unlocked and could read everything anyway; the backup is encrypted with a passphrase |
| SEC-15 | Encryption binds the field name but not the record id, so someone with write access could swap sealed values | Write access already allows deleting or replacing data; binding ids would need a migration                 |

## Owner actions

Only the repository owner can do these. They are tracked here until done.

- **SEC-1 / G-05 (high):** give Mindspace its own origin before public launch. Until then, confirm
  that no other GitHub Pages site exists on the account, and don't create one.
- **SEC-4 / G-02:** turn on branch protection (a ruleset) for `main` and require CI.
- **G-04:** confirm two-factor authentication on the GitHub account.
