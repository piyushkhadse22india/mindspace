# Release readiness: ready to prepare the usability test

Project manager's assessment, 2026-12-30. Live at
https://piyushkhadse22india.github.io/mindspace/.

**Verdict:** the app and the kit in [`docs/research/`](../research/README.md) are ready for the M6
moderated usability test with up to five adult testers. **The first session waits for a clinician**, who
reads the safety parts first; the [release checklist](../product/release-checklist.md) always said so,
and this report left it out until 2026-12-30. **Not yet ready for public launch**: the owner actions
below come first.

## What is in this release

PRD requirements R1–R32, with automated tests:

| Area        | Requirements                                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Put it down | R1 typing, R2 voice with consent, R3 drafts never lost, R20 quick capture (shortcut and Android share)                                                                                                                                                        |
| Sort        | R6 thought cards, R7 one at a time, R8 two-tap routing, R4 deliberate close, R32 an honest, warmer ending, R16 "Lighter than before?", R18 "This came back"                                                                                                   |
| Ways out    | R9 Act, Plan, Soothe, Release; R19 5-4-3-2-1 grounding; R17 plan check-in; R26 worry time; R30 steps that follow through; R31 "Pretend it's mine"                                                                                                             |
| Keep        | R10 History, R24 correct or delete one thought, R25 look-back, R11 encrypted backup, R12 night mode                                                                                                                                                           |
| Protect     | R5 Help now, R13 safety plan, R14 install and offline, R15 app lock with encryption at rest                                                                                                                                                                   |
| Feel        | Direction D night companion (never on Help now, the safety check or the close after it), R21 name your companion, R22 a companion you can touch, R23 the interface upgrade; R27 an optional light theme, R28 a place to play with it, R29 a clearer first run |

## Evidence

| Check                               | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit and component tests            | 934 passing; CI also enforces coverage                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Browser tests (Pixel 7 and desktop) | 294, in Chromium, on every change; every pull request also runs the phone set in Safari’s and Firefox’s engines. They include real double taps on small phones, text at 200%, contrast measured on the painted pixels in the dark, night and light colours, axe WCAG 2.2 AA scans of the main screens, plus separate checks for the light and dark settings, night mode, 320 px, reduced motion, offline, app lock and the share target. Not every screen is scanned in every combination |
| Dependencies                        | `npm audit`: 0 vulnerabilities (moderate and above)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Static analysis                     | CodeQL passes in CI                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Release review, R1–R16              | Four separate reviewer agents (QA, accessibility, security, product/UX) on 2026-12-17: 0 blockers; every P0 and P1 finding fixed ([triage](release-review.md))                                                                                                                                                                                                                                                                                                                            |
| Release review, R17–R21             | Four separate reviewer agents on 2026-12-24: 0 blockers, 7 high; all high findings fixed with tests ([report](reviews/r17-r21.md))                                                                                                                                                                                                                                                                                                                                                        |
| Release review, R22–R23             | Two separate reviewer agents on 2026-12-25, before merge: 2 high findings and 23 others; 24 fixed, 1 accepted ([report](reviews/r22-r23.md))                                                                                                                                                                                                                                                                                                                                              |
| Release review, R24–R27             | One separate reviewer agent on 2026-12-25, before merge: 0 blockers, 5 medium and 8 low findings; 12 fixed, 1 accepted. A second look at the fixes found 5 more, all fixed ([report](reviews/r24-r27.md))                                                                                                                                                                                                                                                                                 |
| Release review, R28–R29             | One separate reviewer agent on 2026-12-29, before merge: 0 blockers, 1 high, 5 medium and 7 low findings, all fixed ([report](reviews/r28-r29.md))                                                                                                                                                                                                                                                                                                                                        |
| Release review, R30–R32             | One separate reviewer agent on 2026-12-29, before merge: 1 blocker, 2 high, 10 medium and 7 low findings. The blocker and both high findings are fixed with tests; 3 low ones are left, for the reasons given. A second look at the fixes found 1 medium and 2 low more; 2 are fixed ([report](reviews/r30-r32.md))                                                                                                                                                                       |
| Review against failures             | One separate reviewer agent on 2026-12-30, before merge: 0 blockers, 2 high, 8 medium and 6 low findings; 15 fixed, 1 written down. A second look at the fixes found 1 medium and 3 low more, all fixed ([report](reviews/when-something-breaks.md))                                                                                                                                                                                                                                      |

All reviews were done by AI agents. No clinician, security professional or person using a screen
reader has reviewed the app yet.

### What the round against failures changed

1. **Safety:** one damaged record, or storage that failed, could leave an empty page without Help now. Whatever
   breaks now leaves the header, the helplines and a way on ([ADR 0018](../adr/0018-when-something-breaks.md)).
2. **Safety:** a reload could go past the safety question. It is now asked again until it is answered.
3. **Nothing lost:** words begun in a step survive a reload, and damaged entries keep what can be read.

### What the R30–R32 review changed

1. **Safety:** the companion could show words about suicide back to the person who had typed them, without
   the safety question. It now shows only words that were kept, and nothing is kept without the check.
2. **Honesty:** a thought moved to another way out in History gave its words a new meaning: a kind word to a
   friend came back as "a small step (done)". Words now keep the meaning they were written with.

### What the R28–R29 review changed

1. **Safety:** with the play screen's address open, a reload could put it in place of an unanswered safety
   question. Play is now ruled out while a question is waiting, and leaves no page behind.
2. **Access:** at 200% text the play buttons ran over each other. The rows now follow the text size.

### What the R24–R27 review changed

1. **Honesty:** worry time said "nothing is waiting" when a plan was being held back. It no longer
   makes that claim.
2. **Nothing lost:** a correction being written in History now survives a tap on Help now, and
   thoughts left for worry time move along when that time changes.

### What the R22–R23 review changed

1. **Safety:** on small phones, half a double tap could answer "No, I'm safe right now" for someone.
   New controls now wait a moment before they take a tap; Help now never waits.
2. **Honesty:** Saved said "1 planned" for a plan the person had skipped, which would never come back.
   It now lists only what was done.

### What the R17–R21 review changed

Three findings mattered most; the [report](reviews/r17-r21.md) lists all 47.

1. **Safety:** the question about suicide and self-harm could be skipped by reloading, and wasn't asked
   when such words were first typed on Separate. Both now ask.
2. **Privacy:** words shared from another app into a closed Mindspace were sent to the host in the page
   address. An earlier version of this page said that was fixed; it was not. Shared words are now
   never part of an address, checked against a logging server.
3. **Trust:** an older tab could write its old draft over newer words, and "Delete everything" in one tab
   could be undone by another. Both fixed.

## Known and accepted

- **That the safety question came up is remembered in the tab** until it is closed (ADR 0018, hazard H-28),
  which closes REV4-8. For the clinical reviewer to confirm.
- **The safety question says "Your words are saved"** also when saving failed or they were too long to keep
  (hazard H-30). Its wording changes only with a clinician.
- **Privacy limits** (in the threat model): feeling words and response metadata stay in clear under
  the app lock; plaintext written before the lock was turned on may persist in browser files; backup
  export while unlocked doesn't re-ask the passcode; text shared in while locked is lost if the app
  closes before unlocking; and if site data is cleared while the app stays installed, the next share
  goes to the host, which refuses it.
- **The safety check matches phrases** in English, Hinglish and Hindi. It will miss other wording.
- **Session length:** a four-thought session took about 5 minutes against the 2–4 minute target
  before the review fixes removed taps and waits; re-measure in M6.

## Owner actions

The clinical review comes before the usability test, the rest before public launch.

1. **Own origin (SEC-1, high):** move hosting to an isolated origin such as free Cloudflare Pages
   (`*.pages.dev`), which also sends the security headers in G-01. The build is ready
   ([ADR 0015](../adr/0015-own-origin.md)).
2. **Clinical review, before the first test session**, of Help now, the safety check and safety plan wording, the hazard log (H-01 to
   H-31) and the companion's tone.
3. **Branch protection** on `main` requiring CI (SEC-4), and two-factor login.
4. **Dependency graph** on, so the dependency-review check can run.
5. **Real screen-reader passes** with TalkBack (Android) and VoiceOver (iPhone).
6. **Licence** decision for the code.

The full list with how-to is in the [release checklist](../product/release-checklist.md).
