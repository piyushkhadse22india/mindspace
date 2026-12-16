# Threat model

Method: STRIDE for security, LINDDUN for privacy. Controls are mapped to the areas of the
[OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) that
apply to a client-only app. Review at every milestone and whenever data leaves the device.

Last reviewed: 2026-12-16 (M5, app lock)

## What we protect

| Asset                                            | Sensitivity                                                   | Where                      |
| ------------------------------------------------ | ------------------------------------------------------------- | -------------------------- |
| Dump text and drafts (people's private thoughts) | Very high: may reveal mental health, relationships, self-harm | IndexedDB on the device    |
| Voice consent record                             | Low                                                           | IndexedDB                  |
| The deployed app code                            | High: tampering would reach every user                        | GitHub repo → GitHub Pages |

## Who might attack

- **Someone with the unlocked phone** (partner, parent, flatmate). The most realistic threat.
- **A malicious dependency** pulled in through npm (supply-chain attack).
- **Someone who takes over the GitHub account** and ships altered code.
- **Script injection** (XSS) through text that is later rendered as HTML.
- **A network attacker** on public Wi-Fi.
- **Browser extensions** with access to all sites (out of our control; stated in the privacy notice).

## STRIDE

| Threat                 | Example                                                               | Controls in place                                                                                                                                          | Gap / plan                                                                                      |
| ---------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Spoofing               | Fake copy of the app phishing for thoughts                            | Single official URL in README                                                                                                                              | Custom domain later                                                                             |
| Tampering              | Altered build deployed                                                | Builds only in GitHub Actions from `main`; pinned dependencies with lockfile; Dependabot; CodeQL                                                           | Branch protection and required reviews (G-02)                                                   |
| Tampering              | Malicious npm package                                                 | Exact versions, `npm ci`, `npm audit` in CI, small dependency tree                                                                                         | Add SBOM at M5                                                                                  |
| Repudiation            | n/a: no accounts or shared data                                       | —                                                                                                                                                          | —                                                                                               |
| Information disclosure | Someone reads thoughts on an unlocked phone                           | Optional app lock: passcode on every start and after 5 minutes away; private text encrypted at rest with AES-256-GCM under a PBKDF2-wrapped key (ADR 0009) | People who don't turn it on; data is readable while unlocked                                    |
| Information disclosure | Someone copies the browser's storage and guesses the passcode offline | PBKDF2-SHA-256 600k with random salt; honest strength guidance; 6-character minimum                                                                        | Short numeric passcodes remain guessable in minutes on a GPU; Argon2id when browsers support it |
| Denial of service      | Lock screen keeps someone in crisis from help                         | Help now and the safety plan never need the passcode; no lockout, only a capped pause                                                                      | —                                                                                               |
| Information disclosure | XSS steals stored thoughts                                            | React escapes text; lint bans HTML injection and eval; CSP `script-src 'self'`, `default-src 'none'`                                                       | Header CSP (G-01)                                                                               |
| Information disclosure | Data sent to third parties                                            | No third-party requests (ADR 0004), tested end to end; `no-referrer`                                                                                       | —                                                                                               |
| Information disclosure | Network interception                                                  | HTTPS only (GitHub Pages), `upgrade-insecure-requests`                                                                                                     | HSTS preload with custom domain                                                                 |
| Tampering              | A stale or poisoned offline cache serves old or altered code          | Worker serves only its own origin; the cache is versioned by content hash and old caches are deleted; updates need the person's tap (ADR 0010)             | Header CSP for the worker script itself (G-01)                                                  |
| Denial of service      | Huge input freezes the app                                            | 20,000-character limit in UI and data layer                                                                                                                | —                                                                                               |
| Denial of service      | Browser evicts storage                                                | `navigator.storage.persist()` requested on first save                                                                                                      | Encrypted backup (M4)                                                                           |
| Elevation of privilege | Clickjacking via framing                                              | Low impact (no privileged actions)                                                                                                                         | `frame-ancestors 'none'` needs headers (G-01)                                                   |

## LINDDUN (privacy)

| Threat                | Status                                                                                |
| --------------------- | ------------------------------------------------------------------------------------- |
| Linking / identifying | No accounts, IDs or analytics; nothing to link                                        |
| Detecting             | No network traffic from the app reveals usage                                         |
| Data disclosure       | Stays on device; voice audio goes to the browser vendor only after consent (ADR 0006) |
| Unawareness           | Plain-language privacy notice; voice notice names Google and Apple                    |
| Non-compliance        | See [privacy](../privacy/privacy.md) for DPDP Act position                            |

## Controls by ASVS area

| Area                                  | Implementation                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Encoding and injection                | All user text rendered by React as text; no HTML sinks (lint-enforced); tests cover markup input |
| Validation                            | `validateDumpText` normalises and limits input before storage; control characters stripped       |
| Web frontend security                 | CSP via meta, referrer policy, no inline scripts or styles, no source maps in production         |
| Data protection                       | Local only; persistent storage requested; encryption at rest at M5                               |
| Secure configuration and dependencies | Pinned versions, lockfile, `engine-strict`, Dependabot, `npm audit`, CodeQL                      |
| Error handling                        | Failures shown to the person in plain words without losing their text; no stack traces in UI     |

## Open gaps

| ID   | Gap                                                     | Plan                                                                 | Due                  |
| ---- | ------------------------------------------------------- | -------------------------------------------------------------------- | -------------------- |
| G-01 | No HTTP security headers on GitHub Pages                | Move hosting to a free host with headers (ADR 0005)                  | Before public launch |
| G-02 | Branch protection not yet enabled                       | Turn on in repo settings; require CI to pass                         | Now (owner action)   |
| G-03 | ~~Data readable on an unlocked device~~                 | Closed by the optional app lock (ADR 0009) for people who turn it on | Done (M5)            |
| G-04 | Two-factor authentication on the owner's GitHub account | Owner to confirm enabled                                             | Now (owner action)   |
