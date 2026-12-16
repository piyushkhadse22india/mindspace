# M5 spec: Protect

Requirements R13–R15 in the [PRD](../PRD.md), plus the first-run welcome. Status: in progress, being
built in parallel on `feat/m5-safety-plan-offline`, `feat/m5-app-lock` and `feat/ux-polish`.

M5 makes Mindspace safe to put in a stranger's hands. It covers what helps in a bad moment (a safety plan),
who else can read the phone (app lock and encryption at rest), and whether the app still works
without signal (install and offline).

## 1. Safety plan (R13)

Draws on the principles of the Safety Planning Intervention (Stanley & Brown, 2012): know what helps,
know who to reach, know which professionals to contact. Mindspace keeps a deliberately small part of it. It
does **not** reproduce the Stanley–Brown Safety Plan form, which is copyrighted and needs the authors'
written permission for changes or electronic use. If we ever want the full form, ask them first.

| Field                  | Rules                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| Someone I trust: name  | Optional, up to 60 characters                                                                     |
| Someone I trust: phone | Optional; digits, spaces, `+`, `-`; stored as dial digits; shown as a `tel:` link **and** as text |
| Things that help me    | Up to three, each up to 120 characters                                                            |

- **Where it appears:** on Help now, after the urgent line ("If you might act on thoughts of
  suicide…") and before the helplines. Edited with **Make a plan** or **Edit plan** on the same screen.
- **Storage:** `settings.safetyPlan`, **unencrypted**, even when app lock is on, so it can be read
  while the app is locked. The person is told this in one line beside the form.
- **Never:** prefilled examples presented as the person's own, any scoring, or any message sent on
  the person's behalf.
- **Hazards:** H-20 (a wrong or outdated number in the plan delays help; mitigated by showing the
  number as typed and a "check this number" hint) and H-21 (the plan reveals a private contact to someone
  holding the phone; mitigated by keeping it optional and telling the person it's readable while locked).

## 2. App lock and encryption at rest (R15)

| Decision         | Value                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| Default          | Off. Turned on in Your data → App lock                                                          |
| Passcode         | At least 6 characters; a passphrase is recommended in the UI                                    |
| Key derivation   | PBKDF2-HMAC-SHA-256, 600,000 iterations, random salt → key-encryption key (KEK)                 |
| Data key         | Random AES-256-GCM data-encryption key (DEK), wrapped by the KEK and stored only wrapped        |
| Encrypted fields | `dumps.text`, `drafts.text`, `thoughts.text`, `thoughts.step`                                   |
| Left plain       | Ids, timestamps, statuses, outcomes, answers, feeling word, planned time, settings, safety plan |
| When it locks    | On every app open, and after 5 minutes hidden                                                   |
| Failed attempts  | Growing delay between attempts; **never** a hard lockout or automatic erase                     |
| Forgot passcode  | **Erase everything and start over**, with a two-step confirmation                               |
| Help now         | Reachable from the lock screen without unlocking                                                |
| Decision record  | ADR 0009                                                                                        |

- The DEK lives in memory only while unlocked and is dropped on lock.
- Turning the lock on encrypts existing records in one transaction. Turning it off (after entering
  the passcode) decrypts them.
- Backups still work: data is decrypted in memory, then encrypted with the backup passphrase (ADR 0008).
- Search and History run on decrypted data in memory after unlocking.
- **Hazards:** H-18 (a forgotten passcode loses data; the screen warns and suggests a backup first) and
  H-19 (the lock delays reaching help; mitigated because Help now and the safety plan work while locked).

## 3. Install and offline (R14)

- **Service worker** precaches the app shell (HTML, JS, CSS, icons) so Mindspace opens with no network.
  It stays within CSP (`worker-src 'self'`), and registration must not use an inline script.
- **Updates are prompt-based:** "A new version is ready" with **Reload**. Never auto-reload: someone
  may be mid-unload.
- **Manifest:** name "Mindspace", `start_url` and `scope` `/mindspace/`, `display: standalone`, theme and
  background colours from the design tokens, and icons `icons/icon-192.png`, `icons/icon-512.png`,
  `icons/maskable-512.png` (purpose `maskable`). Plus `<link rel="apple-touch-icon">` for iPhone.
- **Decision record:** ADR 0010 (service-worker approach and update policy).

## 4. First-run welcome (design)

Shown once, before the first Unload. No more than three short points: what Mindspace is for; that
everything stays on this device; that Help now is always one tap away. One button, **Start**. The header
and **Help now** remain visible throughout. Stored as `settings.welcomed`.

## Acceptance criteria

- Safety plan: saving, editing and clearing work; invalid phone numbers are refused with a plain
  message; the plan shows on Help now while the app is locked; `tel:` link digits match the shown text.
- App lock: after locking, IndexedDB contains no plaintext for the four encrypted fields (end-to-end test
  reads raw IndexedDB); a wrong passcode shows a calm message and a growing delay; Help now works from the
  lock screen; unlocking restores History and search; turning the lock off restores plaintext; erase
  works only after two confirmations.
- Offline: after one online visit, reload with the network off still opens the app and saves an unload
  (end-to-end test with the browser offline).
- Updates never reload the page without a tap.
- Welcome: shown once only; Help now is reachable while it's showing.
- axe clean on every new screen in light, dark and night modes.

## Edge cases

| Case                                                 | Behaviour                                              |
| ---------------------------------------------------- | ------------------------------------------------------ |
| Lock turned on with a draft in progress              | Draft is encrypted with the rest                       |
| App hidden for 5 minutes mid-unload                  | Locks; after unlocking the draft is still there        |
| Browser without Web Crypto                           | App lock option hidden; everything else works          |
| Safety plan phone left empty                         | Name shows without a call button                       |
| Update available during the safety check or Help now | Prompt waits until the person is back on Unload        |
| Restore a backup into a locked app                   | Must unlock first; restored text is encrypted on write |

## Sources

- Stanley, B. & Brown, G. K. (2012). Safety Planning Intervention: A brief intervention to mitigate
  suicide risk. _Cognitive and Behavioral Practice_, 19, 256–264.
  [PDF via RCPsych](https://www.rcpsych.ac.uk/docs/default-source/improving-care/nccmh/suicide-prevention/monthly-clinic/safety-planning-intervention_stanley_brown-2012.pdf)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
  (PBKDF2-HMAC-SHA-256, 600,000 iterations)
