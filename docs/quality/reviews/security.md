# Mindspace pre-release security and privacy review

Reviewed: `origin/main` at `beb8e77` (2026-12-16). Read-only review: no code changed, nothing committed.
Method: code reading of crypto, data layer, lock UI, PWA worker, CSP, workflows; targeted probe tests (vitest +
fake-indexeddb, deleted afterwards); production build inspection; `npm audit`; GitHub API check of branch protection.

## Summary

| Severity | Count |
| -------- | ----- |
| Critical | 0     |
| High     | 1     |
| Medium   | 3     |
| Low      | 8     |
| Info     | 6     |

Top issues: shared `github.io` origin exposes IndexedDB and the offline cache to every other Pages site on the account
(SEC-1); the safety plan can be edited or removed while the app is locked (SEC-2); the service worker can precache a
stale `index.html` and break the whole app, Help now included, after an update (SEC-3); `main` has no branch protection
while every push auto-deploys (SEC-4).

Checks run: `npm audit --audit-level=low` → 0 vulnerabilities. Crypto, lock, backup and PWA unit tests: 7 files,
50 tests, all pass. Build output: no external URLs fetched, fonts served from own origin, no source maps, CSP meta
first in `<head>`.

---

## Findings

### SEC-1 · High · Hosting / origin isolation: Mindspace shares its origin with every other GitHub Pages site on the account

- **Description.** The app is served at `https://<account>.github.io/mindspace/`. The browser's security boundary is
  the origin (`https://<account>.github.io`), not the path. IndexedDB, Cache Storage, service worker registrations and
  `navigator.serviceWorker.getRegistration('/mindspace/')` are all shared with the account's user site and every
  other project site (`/<any-repo>/`).
- **Exploit scenario.** Any other Pages site on the same account that gets a script injected (an XSS bug, a
  compromised npm dependency, a third-party CDN script in a demo project) can, from the user's browser:
  1. read the `mindspace` IndexedDB: all plaintext when the lock is off; when on, the salt + wrapped key + ciphertext for
     offline guessing;
  2. **poison Cache Storage** `mindspace-<version>` by `cache.put()`-ing a modified `index.html` or JS bundle. The
     Mindspace worker is cache-first (`buildPlugin.ts:97-101`), so the altered code runs inside Mindspace on every
     later launch, captures the passcode at unlock and reads everything. This persists until the next deploy;
  3. delete the `appLock` settings row (sealed data then shows as `enc1:` gibberish and new writes are plaintext), or
     post `SKIP_WAITING` to a waiting worker.
- **Evidence.** `vite.config.ts:49` (`base: '/mindspace/'`), `SECURITY.md` scope URL, `docs/adr/0005-hosting-github-pages.md`,
  `src/pwa/buildPlugin.ts:93-101`.
- **Fix.** Before public launch, serve Mindspace from its own origin: a custom domain or subdomain, or the header-capable
  host already planned for G-01 (e.g. `mindspace.pages.dev`). Until then, the owner should confirm no other Pages site
  exists on the account and not create one. Optionally the worker can check integrity: store a SHA-256 per asset in
  `sw.js` and refuse cached responses that don't match. That is cheap, because the plugin already hashes every file.
- **Docs out of date.** Yes. The threat model doesn't mention same-origin co-tenancy. Add it as a gap tied to G-01, and
  make ADR 0005's "risk is low" note mention it.
- **Note.** I couldn't list the account's other Pages sites: the session's GitHub access is limited to this repo.
  Severity is High because of the impact (persistent code injection). Likelihood depends on the account having other
  Pages sites.

### SEC-2 · Medium · Safety plan (H-20/H-21): anyone holding the locked phone can change or delete the trusted contact

- **Description.** Help now is deliberately reachable without the passcode (H-19). But the same screen also renders
  **Edit plan / Make a plan** and the editor's save and remove actions, with no lock check. `saveSafetyPlan` and
  `removeSafetyPlan` don't check the lock either.
- **Exploit scenario.** In the threat model's most realistic attacker case (partner, parent, flatmate; possibly
  controlling or abusive), that person picks up the locked phone, opens Help now and replaces "Call Asha 98…" with
  their own number or a dead number, or deletes the plan. Nothing tells the owner it changed. In a crisis the person
  taps the trusted-contact button and reaches the wrong person. Reading the plan while locked is a documented
  trade-off. Silent _tampering_ is not covered.
- **Evidence.** `src/app/App.tsx:96` (`help` route is never gated), `src/features/help/HelpScreen.tsx:59-92` (edit and
  make-plan controls always rendered), `src/features/help/SafetyPlan.tsx:91,100`, `src/data/safetyPlan.ts:15-21`.
- **Fix.** While `lockStatus === 'locked'`, show the plan and the call buttons but replace **Edit plan** with "Unlock to
  edit" (route to the lock screen and come back). Optionally store `updatedAt` and show "Last changed 3 Dec". Keep
  viewing and calling passcode-free (H-19 unaffected).
- **Docs out of date.** Yes. Add to the clinical safety log (H-20/H-21 controls) and to the STRIDE tampering rows.

### SEC-3 · Medium · Service worker: precache can store a stale `index.html` and leave the app blank (Help now included)

- **Description.** `install` runs `cache.addAll(ASSETS.map(toUrl))` with the default cache mode, so the browser HTTP
  cache can answer it. GitHub Pages sends `Cache-Control: max-age=600`.
- **Scenario.** First visit at t0 caches `index.html` v1 in the HTTP cache. A deploy at t0+3 min removes the v1 bundle
  from Pages. On return, `registration.update()` fetches the new `sw.js` (which bypasses the HTTP cache) and installs.
  Its `addAll` takes **v1 `index.html` from the HTTP cache** (still fresh) and the v2 assets from the network. The
  person taps Reload; activation deletes the v1 cache. Every navigation now serves the v1 shell, which references
  `index-<v1>.js`. That file isn't in the cache, falls through to the network and gets a 404. Result: a blank app,
  Help now included, until the next deploy. There's no integrity or version check between the shell and the asset list.
- **Evidence.** `src/pwa/buildPlugin.ts:69-71` (install), `:97-101` (navigation → cached `index.html`), `:73-79`
  (old caches deleted).
- **Fix.** Precache with `new Request(toUrl(p), { cache: 'reload' })` (what Workbox does) and fail install unless every
  `response.ok`. Optionally add the build version to `index.html` and compare it in the worker. Add a unit test that
  the generated worker source uses `cache: 'reload'`.
- **Safety link.** H-19/H-02 (Help now always reachable): a broken shell blocks the Help now route too. Consider a
  tiny static `help.html` fallback.

### SEC-4 · Medium · Supply chain / release: `main` is unprotected while every push to `main` deploys to all users

- **Description.** `deploy.yml` builds and deploys on every push to `main`. The GitHub API returns
  `Branch not protected` for `main` and there are no rulesets, so G-02 is still open. A single leaked token, a
  compromised session with push rights, or a mistaken push ships code to every user. With SEC-1 and the cache-first
  worker, a bad build persists on devices until the next deploy.
- **Evidence.** `.github/workflows/deploy.yml:3-6`; `gh api repos/<owner>/mindspace/branches/main/protection` → 404
  "Branch not protected"; `gh api .../rulesets` → `[]`.
- **Fix.** Add a ruleset on `main`: require a PR, require the `CI` (quality, e2e) and CodeQL checks, block force-pushes
  and deletions, optionally require signed commits. Add required reviewers on the `github-pages` environment. Confirm
  2FA (G-04).
- **Docs.** The threat model correctly lists G-02 as "Now (owner action)". It is still open and is a launch blocker.

### SEC-5 · Low · Privacy: feeling labels and response metadata are stored in clear under the app lock

- **Description.** With the lock on, `thoughts.feeling` (e.g. `ashamed`, `scared`, `numb`), `breathed`, `stepDone`,
  `outcome`, `influence`/`timing`/`intensity`, `dumps.lighter`, `dumps.source` and every timestamp stay plaintext.
  ADR 0009 justifies clear fields as "indexed fields … reveal timing and choices, not words". `feeling` is not indexed,
  and it _is_ a word: a mental-health affect label tied to a time.
- **Scenario.** Someone who copies the browser profile sees "23:40 Tue — ashamed; 01:10 Wed — scared" without the
  passcode.
- **Evidence.** `src/data/appLock.ts:19-23` (sealed field list), `src/data/db.ts:29`, `src/data/responses.ts:203-207`.
- **Fix.** Seal `thoughts.feeling` too (store `enc1:` and validate after opening). It isn't indexed, so queries aren't
  affected. Decide explicitly on `intensity` and `lighter`.
- **Docs out of date.** Yes. ADR 0009 and `privacy.md` should list exactly which fields stay readable while locked.

### SEC-6 · Low · App lock: lock state isn't shared between tabs or windows; a cross-tab race can make data permanently unreadable

- **Description.** The key and status are module globals per tab (`appLock.ts:27-28`). **Lock now**, auto-lock,
  **Turn off** and **Erase everything** in one tab don't reach another open tab or installed window, which stays
  unlocked and showing decrypted text. If tab A turns the lock off while tab B (still holding the key) seals a value
  and writes it after A's transaction, the ciphertext lands with no key left anywhere. It shows as `enc1:…` forever,
  and turning the lock on again double-seals it.
- **Evidence.** Probe test P2b: value sealed before `disableAppLock`, written after it, rendered by `getHistory()` as
  raw `enc1:` text. `src/data/appLock.ts:97-110, 245-304`.
- **Fix.** Use a `BroadcastChannel('mindspace-lock')` to broadcast `locked` / `disabled` / `erased`, so other tabs call
  `lockNow()` / `resetLockState()` and reload. In `sealField`, re-check that the lock record still exists inside the
  write transaction, or have repositories retry when the record vanished.
- **Docs.** ADR 0009 should note the single-tab assumption.

### SEC-7 · Low · App lock: a write that lands during "Turn on" stays plaintext at rest until the next unlock

- **Description.** `enableAppLock` snapshots, seals outside the transaction, then writes only unchanged values. A
  value written in between (from another tab; the Unload screen is unmounted while on Your data) stays plaintext, also
  while locked, until the next successful unlock runs `sealLeftovers`. If the person never unlocks again, it stays
  plaintext.
- **Evidence.** Probe P1b: a dump inserted just before the sealing transaction stayed plaintext after enable and after
  `lockNow()`, and was sealed only by `unlock()`. `src/data/appLock.ts:176-222, 230-242, 85-92`.
- **Fix.** After the record is stored and `key` is set, call `sealLeftovers()` once more at the end of
  `enableAppLock`, or loop until the snapshot is stable as `disableAppLock` does. ADR 0009 documents the behaviour, so
  this is a hardening item.

### SEC-8 · Low · Wrong-passcode pause can be bypassed by reloading, and doesn't apply to Change passcode or Turn off

- **Description.** The failure count is React state in `LockScreen`. A reload resets it, so the documented "growing
  pause (1 s doubling to 30 s)" doesn't throttle a determined guesser. The PBKDF2 cost (~0.3–1 s per guess) is the
  only real brake. The Current passcode fields in **Change passcode** and **Turn off** have no pause at all, so
  someone who finds the app unlocked can guess the passcode there and read the data later or from a copied profile.
- **Evidence.** `src/features/lock/LockScreen.tsx:28-29, 44-66`; `src/features/lock/AppLockSettings.tsx:57-75, 186, 211`.
- **Fix.** Persist `{failures, lastFailureAt}` in the settings table (not secret) and apply `retryDelayMs` on all
  three passcode entry points. Keep "no lockout" (H-19).
- **Docs out of date.** ADR 0009 and the threat model imply the pause is a control. Say it is UI-level only.

### SEC-9 · Low · Encryption at rest doesn't remove plaintext already written; deletion isn't forensic

- **Description.** Turning on the lock overwrites records with ciphertext, and Delete everything clears tables. The
  browser's storage engines (LevelDB in Chromium, SQLite in WebKit, Firefox) keep stale pages and log files until
  compaction, so pre-lock plaintext and deleted entries can survive in the profile on disk for some time.
- **Scenario.** The "copies the browser's storage" attacker in the threat model recovers older plaintext from a
  profile copy taken soon after the person turned the lock on.
- **Evidence.** `src/data/appLock.ts:202-221`, `src/data/history.ts:204-218`.
- **Fix.** Mostly documentation. Optionally, in `deleteEverything`, use `db.delete()` and reopen (drops the whole
  database file) instead of `clear()`.
- **Docs out of date.** Yes. The threat model and privacy notice should say that turning the lock on protects new and
  rewritten data, and that older copies can linger in browser files for a while.

### SEC-10 · Low · Backup restore: duplicate ids attach thoughts to the wrong unload; restored text skips normalisation

- **Description.** (a) Dump ids in the payload aren't checked for uniqueness. With two dumps sharing `id: 7`,
  `idMap.set` is overwritten: both dumps are inserted, all thoughts attach to the second, and the result reports
  `added: 1`. (b) Restored dump, thought and step text is length-checked only. It doesn't go through
  `normaliseDumpText`, so C0/C1 control characters and bidi overrides (U+202E) are stored. That contradicts the threat
  model's Validation row. Rendering is still safe (React text), so this is integrity, not XSS. Only a file encrypted
  with a passphrase the person enters can trigger it, so the risk comes from a crafted or buggy file, not a remote
  attacker.
- **Evidence.** Probe P3: `{ added: 1 }`, history `[["dump B",["belongs to A","belongs to B"]],["dump A ‮evil\u0007",[]]]`.
  `src/data/backup.ts:55-58, 135-136, 178-191`.
- **Fix.** Reject payloads with duplicate dump ids. Validate `thought.dumpId` against the payload's dump ids. Apply
  `normaliseDumpText` (and re-check non-empty and length) to `text` and `step`. Return `added: toAdd.length`.

### SEC-11 · Low · Backup restore reads the whole file before checking its size

- **Description.** `restoreBackup(await file.text(), …)` loads the whole file. `decryptBackup` then UTF-8-encodes it
  again just to measure it. A multi-GB file picked by mistake can crash the tab. The file also controls PBKDF2
  iterations up to 10 M (≈10–30 s of work on a phone).
- **Evidence.** `src/features/data/DataScreen.tsx:158`, `src/lib/backupCrypto.ts:358`, `:340-343`.
- **Fix.** Check `file.size > MAX_BACKUP_BYTES` before `file.text()`, and measure with `text.length * 3` or the Blob
  size instead of a full encode. Consider capping iterations at 2–3 M.

### SEC-12 · Low · Exporting a backup doesn't re-ask the passcode when the lock is on

- **Description.** While unlocked, anyone holding the phone can open Your data and download every thought, encrypted
  with a passphrase _they_ choose, then send it to themselves. Password managers re-prompt for the master password on
  export for this reason.
- **Evidence.** `src/features/data/DataScreen.tsx:75-90`, `src/data/backup.ts:25-47`.
- **Fix.** When `lockStatus === 'unlocked'`, ask for the current passcode (`openAppLock` check) before `exportBackup`.
  This also applies to **Turn off**, which already asks.

### SEC-13 · Info · Auto-lock timing

- Auto-lock runs only on return after more than 5 minutes hidden (`useLockStatus.ts:201-216`). A visible desktop
  window left unattended never locks, and the OS app-switcher snapshot shows the last screen (private text) while
  hidden. The key stays in memory for the whole time hidden. Consider an idle timeout while visible (e.g. 10 minutes
  without input), and blurring private content on `visibilitychange → hidden` (CSS class), which doesn't conflict with
  the draft flush.

### SEC-14 · Info · Malformed `appLock` row puts the app in a silent can't-save state

- `getLockRecord` validates the row, but `writeKey` only checks that it exists (`appLock.ts:56-59` vs `:97-100`). A
  corrupt row gives status `disabled` while every save throws `LockedError` (probe P4). The failure is safe (no
  plaintext written) but leaves the person stuck. Treat an invalid row as "locked, damaged", with the erase option,
  or surface a clear error.

### SEC-15 · Info · Crypto design notes (no action required)

- AAD binds the field name but not the record id. Someone with write access to storage can swap same-field ciphertexts
  between records, e.g. move one thought's text onto another. Binding `field|id` would need a migration, and
  `saveThoughts` assigns ids inside the transaction. Low value. Record it in ADR 0009.
- `rewrapAppLock` briefly unwraps an extractable copy of the DEK. That is unavoidable for `wrapKey`, scoped to the
  function and acceptable.
- Passcode length is checked on the un-normalised UTF-16 length, then NFC-normalised for derivation. Consistent on
  both sides, so harmless.
- Backup files aren't padded, so file size reveals approximate total text volume.

### SEC-16 · Info · Web hardening opportunities

- Add `require-trusted-types-for 'script'` to the meta CSP (it works in meta) as defence in depth. The app has no HTML
  sinks, so the cost should be small. Test that the Vite preload helper still works.
- The ESLint HTML-sink ban covers `dangerouslySetInnerHTML` and `innerHTML`/`outerHTML` assignment only. Add
  `insertAdjacentHTML`, `document.write`, `createContextualFragment` and `srcdoc` to `no-restricted-syntax` (none are
  used today).
- The worker script itself gets no CSP (headers only). That's acceptable: it's generated and has no dynamic code.
  Already noted as G-01.

### SEC-17 · Info · Supply chain hygiene

- `deploy.yml` uses `actions/setup-node` with `cache: npm` in the release build (`:23-26`). Disable caching in the
  release workflow to rule out cache-poisoning paths, as zizmor recommends.
- `npm ci` runs dependency lifecycle scripts. Only `fsevents` (optional, macOS) declares one. Consider
  `npm ci --ignore-scripts` in CI and deploy.
- CI fails `npm audit` only at `high`. The dependency-review action fails at `moderate` for new deps only. Consider
  `--audit-level=moderate`.
- The threat model says "Add SBOM at M5", but no SBOM step exists. Add `anchore/sbom-action` (pinned) or
  `npm sbom --sbom-format cyclonedx` as a build artifact.
- `CODEOWNERS` covers safety files but not security-critical ones: `src/lib/*Crypto.ts`, `src/data/appLock.ts`,
  `src/data/backup.ts`, `src/pwa/`, `vite.config.ts` (CSP), `.github/workflows/`, `.npmrc`, `package-lock.json`.

### SEC-18 · Info · Documentation drift

- `privacy.md` data inventory omits the `welcomed` and `haptics` settings, and doesn't say that feeling words, answers,
  outcomes and timestamps stay readable while locked (see SEC-5).
- The threat model's "What we protect" table lists dumps/drafts, voice consent and app code. Add thought cards and
  steps, the safety plan (contact name and phone, unencrypted by design), backup files and the lock record.
- ADR 0004 still says "no … remote fonts (system fonts only)". Add a note pointing to ADR 0011 (self-hosted Nunito,
  verified served from own origin).
- Threat model "Validation" row claims all input is normalised before storage. Restore bypasses it (SEC-10).
- Threat model "Information disclosure — unlocked phone" row describes the wrong-passcode pause as a control. It is
  per-page UI only (SEC-8).
- Add SEC-1 (shared origin) and SEC-2 (safety plan tampering while locked) to STRIDE.

---

## Verified as sound

- **Key derivation and wrapping.** PBKDF2-HMAC-SHA-256 at 600,000 iterations (the OWASP 2023 figure), random 16-byte
  salt per wrap (a new salt on every passcode change), AES-256-GCM wrap with a random 12-byte IV and a fixed context
  as AAD. KEK non-extractable. DEK held only as a **non-extractable** CryptoKey after `createAppLock` and
  `openAppLock`. Iteration bounds (100 k–10 M) checked on read.
- **Field encryption.** A fresh random 96-bit IV for every `sealText`, so with one DEK GCM nonce collision risk is
  negligible at this scale. The field name is bound as AAD. `openText` checks the format (exactly two parts, a 12-byte
  IV, base64 regex). Errors are generic (`SealedValueError`, `WrongPasscodeError`), so no oracle detail leaks, and
  GCM failures for a tampered record and a wrong passcode look the same.
- **"enc1:" logic.** "Sealed" means "opens with the key", not "has the prefix". Text the person types that starts with
  `enc1:` is handled correctly in open, seal-all and disable. Reads while locked throw `LockedError`. Writes while
  locked throw instead of writing plaintext.
- **Repositories.** Every write of private text (`saveDump`, `saveDraft`, `saveThoughts`, `saveResponse` step,
  `restoreBackup`) goes through `sealField` before its transaction. Every read (`getDump`, `getThoughts`, `getHistory`,
  `getComingUp`, `loadDraft`, `exportBackup`) goes through `openDump`/`openThought`/`openDraft`. No unsealed
  private-text write path found. `saveAnswers`, `chooseOutcome` and `changeOutcome` touch only non-text fields.
- **Crash consistency.** Enable writes the sealed values and the lock record in **one** transaction. Disable decrypts
  and deletes the record in one transaction, after checking every sealed value is known, with retries. Change passcode
  is a single `put` of a fully formed record. An interrupted operation leaves either the old state or the new one.
- **Erase flow.** Two-step confirmation. Clears all four tables in one transaction and forgets the in-memory key.
  Available from the lock screen by design (H-18).
- **Gating.** `App.tsx:96` renders nothing private while the status is `unknown` or `locked`. Only `#help` bypasses
  it. Hash routes map to a closed set; unknown hashes go to the flow.
- **Backup crypto.** PBKDF2 at 600 k, a random salt and IV per file, the header authenticated as AAD (iteration
  downgrade or IV swap fails decryption), strict header and type checks, a 20 MB cap, and a 10-character passphrase
  minimum. Payload validation copies only known fields (`pick`), so `__proto__` and constructor keys from
  `JSON.parse` are ignored and prototype pollution isn't possible. Enum fields are allow-listed, numbers checked
  finite or safe-integer, and record counts capped. Restore only adds and never overwrites. Restored values are
  sealed when the lock is on.
- **Injection.** No `innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `insertAdjacentHTML` or
  `document.write` in `src`. Lint enforces the main ones. `tel:` links are built only through `telHref`, which
  checks `^\+?\d{3,15}$` and throws otherwise (tests cover `javascript:` payloads). The safety plan phone is
  normalised the same way and re-validated on read (`isSafetyPlan`). The calendar file holds only fixed text,
  RFC 5545-escaped and folded (H-13). Downloads are same-origin blob URLs with fixed filenames.
- **CSP (meta, build only).** `default-src 'none'`, `script-src 'self'`, `style-src 'self'`, `font-src 'self'`,
  `connect-src 'self'`, `worker-src 'self'`, `base-uri 'none'`, `form-action 'none'`, `object-src 'none'`,
  `upgrade-insecure-requests`, injected first in `<head>`. `<meta name="referrer" content="no-referrer">`. Inline
  styles are set only through React's style property (CSSOM, allowed under CSP). No source maps in `dist`.
- **Service worker.** Handles only same-origin GET requests within scope. Ignores other origins. Doesn't add network
  responses to the cache at runtime, so the network can't poison it. Cache is versioned by a SHA-256 of the build
  contents; old `mindspace-*` caches are deleted on activation. Updates wait for the person's tap. Registration
  happens in production only, with no inline script.
- **Privacy.** The production bundle contains no request URLs beyond XML namespaces and React error-doc strings, and
  none of them are fetched. Nunito woff2 files are served from `/mindspace/assets/` (ADR 0011 holds). No analytics,
  cookies, `localStorage`/`sessionStorage` or `sendBeacon`. No `console` logging in app code (lint allows only
  `console.error`; none in `src`), so private text isn't logged. The e2e test fails on any external request. Voice
  runs only after a versioned consent.
- **Supply chain.** `npm audit` reports 0 vulnerabilities. All dependencies are pinned exactly (`save-exact`), with
  `engine-strict`. The lockfile has 390 packages, every one resolved from `registry.npmjs.org` with an integrity hash.
  All workflow actions are pinned to full commit SHAs with version comments, and `persist-credentials: false` is set
  on every checkout. Top-level `permissions: contents: read`; `pages: write` and `id-token: write` only on the deploy
  job; `security-events: write` only for CodeQL. CodeQL runs `security-extended` for JS/TS and Actions. The
  dependency-review action runs on PRs. Dependabot covers npm and GitHub Actions weekly.
