# Release readiness: ready for usability testing

Project manager's assessment, 2026-12-24. Live at
https://piyushkhadse22india.github.io/mindspace/.

**Verdict:** ready for the M6 moderated usability test with up to five adult testers, using the kit in
[`docs/research/`](../research/README.md). **Not yet ready for public launch**: the owner actions below
come first, especially clinical review and the move to an isolated origin.

## What is in this release

PRD requirements R1–R21, all merged, with automated tests:

| Area        | Requirements                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Put it down | R1 typing, R2 voice with consent, R3 drafts never lost, R20 quick capture (shortcut and Android share)                        |
| Sort        | R6 thought cards, R7 one at a time, R8 two-tap routing, R4 deliberate close, R16 "Lighter than before?", R18 "This came back" |
| Ways out    | R9 Act, Plan, Soothe, Release; R19 5-4-3-2-1 grounding; R17 plan check-in                                                     |
| Keep        | R10 History, R11 encrypted backup, R12 night mode                                                                             |
| Protect     | R5 Help now, R13 safety plan, R14 install and offline, R15 app lock with encryption at rest                                   |
| Feel        | Direction D night companion (never on Help now, the safety check or the close after it), R21 name your companion              |

## Evidence

| Check                               | Result                                                                                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit and component tests            | 501 passing; CI also enforces coverage (last measured: 96% of lines, 91% of branches)                                                                                                                                                                   |
| Browser tests (Pixel 7 and desktop) | 100 passing. They include axe WCAG 2.2 AA scans of the main screens, plus separate checks for the light and dark settings, night mode, 320 px, reduced motion, offline, app lock and the share target. Not every screen is scanned in every combination |
| Dependencies                        | `npm audit`: 0 vulnerabilities (moderate and above)                                                                                                                                                                                                     |
| Static analysis                     | CodeQL passes in CI                                                                                                                                                                                                                                     |
| Release review, R1–R16              | Four separate reviewer agents (QA, accessibility, security, product/UX) on 2026-12-17: 0 blockers; every P0 and P1 finding fixed ([triage](release-review.md))                                                                                          |
| Release review, R17–R21             | Built **after** that review. The project manager reviewed the code on 2026-12-24 and fixed four findings (below). No separate QA, accessibility or product/UX review yet                                                                                |

All reviews were done by AI agents. No clinician, security professional or person using a screen
reader has reviewed the app yet.

### Findings from the R17–R21 review, all fixed with tests

1. **Safety:** the plan check-in could quote a thought about suicide or self-harm back on Unload,
   beside "Done" and "Let it rest". It now passes over any thought that would trigger the safety
   check, or whose entry would (H-23).
2. **Privacy:** if the browser had evicted part of the offline cache, words shared from another app
   were sent to the host in the page address. The query is no longer sent (ADR 0013).
3. **Trust:** when shared words didn't fit below a long draft, the app still said they were in the
   box. It now says that not all of them fit.
4. **Look:** quiet buttons on cards ("Done", "Clear", "Delete everything") had the same fill as the card,
   so they looked like plain text. They now have their own fill, checked by a browser test.

## Known and accepted

- **P2 polish** left over from the review is listed in the [triage](release-review.md).
- **Privacy limits** (in the threat model): feeling words and response metadata stay in clear under
  the app lock; plaintext written before the lock was turned on may persist in browser files; backup
  export while unlocked doesn't re-ask the passcode; text shared in while locked is lost if the app
  closes before unlocking; and if site data is cleared while the app stays installed, the next share
  reaches the host in the page address.
- **The safety check matches phrases** in English, Hinglish and Hindi. It will miss other wording.
- **Session length:** a four-thought session took about 5 minutes against the 2–4 minute target
  before the review fixes removed taps and waits; re-measure in M6.

## Owner actions before public launch

1. **Own origin (SEC-1, high):** move hosting to an isolated origin such as free Cloudflare Pages
   (`*.pages.dev`), which also sends the security headers in G-01.
2. **Clinical review** of Help now, the safety check and safety plan wording, the hazard log (H-01 to
   H-24) and the companion's tone.
3. **Branch protection** on `main` requiring CI (SEC-4), and two-factor login.
4. **Dependency graph** on, so the dependency-review check can run.
5. **Real screen-reader passes** with TalkBack (Android) and VoiceOver (iPhone).
6. **Licence** decision for the code.

The full list with how-to is in the [release checklist](../product/release-checklist.md).
