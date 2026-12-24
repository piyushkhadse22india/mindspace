# Release readiness: ready for usability testing

Signed off by the project manager on 2026-12-24 at `main` 09ac5d0, live at
https://piyushkhadse22india.github.io/mindspace/.

**Verdict:** ready for the M6 moderated usability test with up to five adult testers, using the kit in
[`docs/research/`](../research/README.md). **Not yet ready for public launch**: the owner actions below
come first, especially clinical review and the move to an isolated origin.

## What is in this release

PRD requirements R1–R21, all merged and tested:

| Area        | Requirements                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Put it down | R1 typing, R2 voice with consent, R3 drafts never lost, R20 quick capture (shortcut and Android share)                        |
| Sort        | R6 thought cards, R7 one at a time, R8 two-tap routing, R4 deliberate close, R16 "Lighter than before?", R18 "This came back" |
| Ways out    | R9 Act, Plan, Soothe, Release; R19 5-4-3-2-1 grounding; R17 plan check-in                                                     |
| Keep        | R10 History, R11 encrypted backup, R12 night mode                                                                             |
| Protect     | R5 Help now, R13 safety plan, R14 install and offline, R15 app lock with encryption at rest                                   |
| Feel        | Direction D night companion on every screen, R21 name your companion                                                          |

## Evidence

| Check                               | Result on 09ac5d0                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit and component tests            | 497 passing, twice in a row; coverage thresholds met                                                                                             |
| Browser tests (Pixel 7 and desktop) | 98 passing, with axe WCAG 2.2 AA scans on every screen and state, light, dark and night, 320 px, reduced motion, offline, app lock, share target |
| Dependencies                        | `npm audit`: 0 vulnerabilities (moderate and above)                                                                                              |
| Static analysis                     | CodeQL (security-extended) clean                                                                                                                 |
| CI and deploy                       | CI, CodeQL and GitHub Pages deploy green; live deployment serves 09ac5d0                                                                         |
| Independent release review          | 4 reviewers (QA, accessibility, security, product/UX): 0 blockers; every P0 and P1 finding fixed with a test ([triage](release-review.md))       |

## Known and accepted

- **P2 polish not yet done** (listed in the triage): split-at-word-boundary, a few low accessibility
  items (e.g. duplicate "Thought n of m" announcement), progress-bar fill semantics, night contrast tweaks.
- **Accepted privacy limits** (documented in the threat model): feeling words and response metadata
  stay in clear under the app lock; plaintext written before the lock was turned on may persist in
  browser files; backup export while unlocked doesn't re-ask the passcode; text shared in while locked
  is lost if the app closes before unlocking.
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
