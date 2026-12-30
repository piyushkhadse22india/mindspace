# Release review: triage and fix plan

Review of `main` at beb8e77 (2026-12-17) by four independent reviewers who did not build the app.
Full reports: [QA](reviews/qa.md) · [Accessibility](reviews/a11y.md) · [Security](reviews/security.md) ·
[Product and UX](reviews/product-ux.md). Triage by the project manager.

| Reviewer                    | Blocker / critical | High | Medium | Low | Info / suggestions |
| --------------------------- | ------------------ | ---- | ------ | --- | ------------------ |
| QA                          | 0                  | 1    | 7      | 10  | 6                  |
| Accessibility (WCAG 2.2 AA) | 0                  | 3    | 8      | 9   | —                  |
| Security and privacy        | 0                  | 1    | 3      | 8   | 6                  |
| Product and UX              | —                  | 6    | 15     | 9   | top 10             |

Automated checks were already clean (axe: ~200 scans, 0 violations; `npm audit`: 0). Everything below is what
only human-style review finds.

## P0: fix before anyone tests (safety, data loss, blocked users)

| ID(s)          | Problem                                                                                                                                             | Decision                                                                                                                                                                                                                         | Team                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| QA-1           | Leaving a response step (Help now, History, reload) skips it; Plan saved with no time; last thought marks the dump sorted so Lighter is never asked | A thought is "done" only when its step is completed or explicitly skipped; resume lands on the open step                                                                                                                         | Flow                             |
| UX-1           | Saved words reappear in the next Unload; Put it down then duplicates the entry                                                                      | Fix the draft/save race at the source; saving clears the draft for good                                                                                                                                                          | Flow                             |
| QA-3, QA-4     | Draft lost if closed within ~250 ms; Separate edits lost when leaving                                                                               | Persist synchronously-enough on hide (and on every edit for Separate)                                                                                                                                                            | Flow                             |
| UX-2           | Android/browser Back leaves the app during the flow                                                                                                 | Flow steps get history entries; Back steps back (card → previous card, step → its card, Separate → Unload with the entry kept); never exits mid-flow                                                                             | Flow                             |
| UX-3, UX-11    | After the crisis route the smiling companion and "You don't need to hold this right now" appear; the safety check shows the amber glow              | Post-crisis close: no companion, neutral words ("Your words are saved. Look after yourself first."), Help now one tap away. AppHeader gains `plain` (no glow); App passes it on Help, the safety check and the post-crisis close | Flow (App) + Shell (AppHeader)   |
| UX-7, QA-11    | Help now animates; "Transition was skipped" page error                                                                                              | Help now and the safety check never use view transitions; transitions can't throw                                                                                                                                                | Flow                             |
| QA-7           | Update prompt can appear on Help now / safety check                                                                                                 | `UpdatePrompt` gains `suppressed`; App passes it there                                                                                                                                                                           | Shell + Flow                     |
| A11Y-3         | Lock screen's "Need help now" clipped at 320 px                                                                                                     | Buttons may wrap (`.btn` no longer `nowrap`); fixes A11Y-4 text spacing too                                                                                                                                                      | Shell                            |
| SEC-2          | Safety plan editable while locked                                                                                                                   | Viewing and calling stay open while locked; editing says "Unlock to change your plan"                                                                                                                                            | Shell                            |
| QA-6           | Forgot passcode erases the safety plan without saying                                                                                               | Forgot-passcode erase **keeps** the safety plan (it's unencrypted and protective) and says so; Delete everything removes it and says "including your safety plan"                                                                | Security (data) + Shell (words)  |
| SEC-3          | Service worker can cache a stale `index.html` → blank app (Help now too)                                                                            | Precache with `cache: 'reload'`; verify every precached response is ok; navigation falls back to network when the cache is incomplete                                                                                            | Security                         |
| A11Y-1, A11Y-2 | Invisible focus on dark tiles; focus falls to `<body>` in ~15 places                                                                                | Visible focus on every control; focus moves to a sensible target after every replace/remove                                                                                                                                      | Flow + Shell (their own screens) |

## P1: fix in this round (quality, accessibility, trust)

| ID(s)               | Decision                                                                                                                                          | Team                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| QA-2, UX-4          | Lighter asked exactly once per sorted entry; double taps can't skip or repeat it                                                                  | Flow                                 |
| QA-8, QA-12         | Back to a card shows the way out already chosen; Help returns to the card you were on                                                             | Flow                                 |
| A11Y-5              | Suggestion announced: live region exists before its content                                                                                       | Flow                                 |
| A11Y-8              | **No auto-advance on Release**: Continue only (WCAG 2.2.1)                                                                                        | Flow                                 |
| A11Y-9, A11Y-14     | Companion motion runs at most 5 s then rests; no scale snapping under reduced motion                                                              | Shell (Companion) / Flow (breathing) |
| A11Y-6, A11Y-7      | Form errors linked with `aria-describedby` and announced (safety plan, Plan time, backup, app lock) — **wording unchanged** on safety files       | Shell / Flow (Plan)                  |
| A11Y-10, QA-17      | Each History select named for its thought; nav shows where you are on Your data                                                                   | Shell                                |
| A11Y-11             | Chosen tiles and buttons visible in forced colours                                                                                                | Shell                                |
| UX-5, UX-8, QA-18   | Primary action always visible: scroll the suggestion into view; primary button first/full-width; Separate's Looks right reachable (sticky or top) | Flow                                 |
| UX-6                | Gentle transition between cards and steps (internal state), off under reduced motion                                                              | Flow                                 |
| UX-12               | Chosen tiles use light ink, not amber (amber = Act and the mic)                                                                                   | Shell                                |
| UX-13               | Redraw "curious" with a soft open smile; never reads as glum                                                                                      | Shell                                |
| UX-14, UX-17, UX-29 | Styled checkboxes; no textarea resize grips; styled file picker; night tile fits                                                                  | Shell                                |
| UX-15               | Leaf text fits the leaf, no vein crossing; stream fades out softly                                                                                | Flow                                 |
| UX-18               | Destructive actions use a muted rose, never Help-now coral                                                                                        | Shell                                |
| UX-21, UX-22        | The close is the payoff: centred, companion, summary as small outcome chips, one primary action                                                   | Flow                                 |
| UX-23               | No internal word "unload" in the UI: use **entry / entries**                                                                                      | Shell (+ Flow where present)         |
| UX-24, UX-25        | One verb per way out end to end (suggestion button = step button); "Not now" becomes **Skip this step**                                           | Flow                                 |
| UX-9, UX-10         | Lock screen hides History; History has a clear "Put something down" and a visible Your data entry                                                 | Shell                                |
| SEC-8 / QA-5        | Wrong-passcode pause survives reload and applies to Change passcode / Turn off                                                                    | Security                             |
| SEC-6, SEC-7        | Lock state shared across tabs (BroadcastChannel); no plaintext left from writes during Turn on                                                    | Security                             |
| SEC-10, SEC-11      | Restore remaps duplicate ids safely, normalises text, checks `file.size` before reading                                                           | Security                             |
| SEC-14              | Malformed lock record: clear, safe message with the erase option, never a silent can't-save state                                                 | Security                             |

## P2: polish if time allows, otherwise next round

Closed on 2026-12-30. QA-14, QA-15, A11Y-12, A11Y-15, A11Y-19, UX-16 and UX-20 had been fixed along the way.

| Finding        | Result                                                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| QA-9           | A split never cuts a word in two                                                                                       |
| QA-13          | A saved phone number is spaced for reading; what is dialled is unchanged                                               |
| QA-16          | Voice says that it is starting, gives up after 20 s with a message, and never listens once it was stopped              |
| A11Y-13        | A button that can't be used yet has a visible edge. No reason is given in words: each sits right under its empty field |
| A11Y-16        | The mic button's name says what it does; it isn't a toggle as well                                                     |
| A11Y-17, UX-26 | The bar fills with what is done, and is for the eye only: the heading says it once in words                            |
| A11Y-18        | The 112 link in the first line of Help now is as easy to hit as a button                                               |
| UX-19          | Night has a dimmer amber and main button. Help now keeps its full colour on purpose                                    |
| UX-27          | The wordmark is lowercase as a logo; in a sentence the name is Mindspace (`docs/design/direction-d.md`)                |
| UX-28          | The App lock text is shorter, and says on its own line that a forgotten passcode can't be recovered                    |
| SEC-16         | Trusted Types are enforced; one policy, for the address of the offline worker                                          |
| SEC-17         | Installs run no package code; every deployment keeps an SBOM                                                           |
| UX-30          | Stays, see below                                                                                                       |

## Accepted or documented, not changed now

- **SEC-5** feeling labels and response metadata stay in clear under the lock (no free text); documented in the threat model.
- **SEC-9** plaintext written before the lock was turned on may persist in browser files; documented, with advice to use the lock from the start.
- **SEC-12** export while unlocked doesn't re-ask the passcode: the person is already unlocked; documented.
- **Session length** (4 thoughts ≈ 5.2 min vs the 2–4 min target): fixes UX-5, UX-8, UX-24 and A11Y-8 remove taps and waits; re-measure in M6 before changing the flow further.
- **UX-30** "I'm noticing the thought that…" stays (it is the decentering technique); listed for clinical review.

## Owner actions (only the owner can do these)

- **SEC-1 (high):** give Mindspace its own origin before public launch. Recommended: free Cloudflare Pages (`*.pages.dev`), which also sends the security headers in G-01. Confirm whether the GitHub account has other Pages sites.
- **SEC-4:** turn on branch protection for `main` (require CI).
- Real TalkBack and VoiceOver passes; clinical review of safety and companion wording.

## Teams

- **Flow:** `src/app/**`, `src/features/{unload,separate,sort,respond,close}/**`, `src/data/{thoughts,drafts,dumps}.ts`, `src/lib/motion.ts`, `src/styles/flow.css`.
- **Shell (components, utility and safety screens):** `src/components/**`, `src/styles/{global,utility}.css`, `src/features/{welcome,history,data,help,safety,lock}/**` (lock UI only), `src/pwa/UpdatePrompt.tsx`, `index.html`, hazard log.
- **Security (data and platform):** `src/data/{appLock,backup,history,settings}.ts`, `src/lib/*Crypto.ts`, `src/pwa/buildPlugin.ts`, `docs/security/**`, `docs/privacy/**`, ADRs.

Contracts between teams: `AppHeader` gets `plain?: boolean`; `UpdatePrompt` gets `suppressed?: boolean`
(Shell implements, Flow passes them from `App`). Forgot-passcode erase keeps `settings.safetyPlan` (Security
implements in the data layer, Shell changes the words).
