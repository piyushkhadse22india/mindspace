# Roadmap: what to build next

Status: proposal for PM approval · December 2026 · Evidence: [competitive-benchmark.md](competitive-benchmark.md)

## Recommendation

**Make the loop close better, not make the app stickier.** The first release should do five things:

1. Bring planned thoughts back at the time the person chose.
2. Notice, on the device, when a thought keeps coming back.
3. Add a second way to calm down.
4. Make capture one tap from the home screen.
5. Let people name their companion.

Each one is small, free to run, private by construction and safe.

| Now: first release (about 2 weeks)   | Next                                  | Later                                     |
| ------------------------------------ | ------------------------------------- | ----------------------------------------- |
| F1 Plan check-in                     | F6 Hindi interface                    | F12 Thinking-trap cards                   |
| F2 "This came back" (loop detection) | F7 Worry time                         | F13 On-device transcription               |
| F3 5-4-3-2-1 grounding in Soothe     | F8 Gentle look-back                   | F14 Opt-in AI splitting (needs a new ADR) |
| F4 Quick capture: shortcut and share | F9 Light theme                        |                                           |
| F5 Name your companion               | F10 Edit or delete one thought        |                                           |
|                                      | F11 Summary to share with a therapist |                                           |

## How we scored

**RICE score = Reach × Impact × Confidence ÷ Effort.**

| Factor     | How it's measured                                                         | Values used                                        |
| ---------- | ------------------------------------------------------------------------- | -------------------------------------------------- |
| Reach      | People out of every 100 monthly active users who would meet it in a month | 0–100                                              |
| Impact     | How much it helps each person who meets it                                | 0.25 minimal, 0.5 low, 1 medium, 2 high, 3 massive |
| Confidence | How sure we are of the reach and impact numbers                           | 50–80%                                             |
| Effort     | Person-weeks to build                                                     | number of weeks                                    |

These are planning estimates, not measurements. Once real users try the app, replace them with figures
from the M6 usability test.

Every feature must pass these filters:

1. **A short exit, not a destination.**
2. **No streaks, scores or guilt.**
3. **Private by default.** Nothing leaves the device unless the person chooses it.
4. **Safety first.** Help now is never hidden.
5. **Free to build and run.** No paid APIs and no servers.

## Candidates

### F1 Plan check-in · Now

**Status:** built (`feat/checkin-cameback`, PRD R17). One card on Unload, daytime only, never while
locked; oldest due plan first; Done and Let it rest are stored on the thought (`checkIn`,
`checkInAt`), New time moves `plannedFor` with the Plan quick picks. After one is handled the next
waits for the next visit to Unload, so a backlog never arrives as a queue. Shown in History.

- **Problem:** Plan currently ends with a calendar file. When the chosen time arrives, the app doesn't
  bring the thought back, so it never truly closes.
- **Evidence:** Worry postponement, which parks a worry until a set time, has small but consistent
  effects on worry duration across 7 trials ([meta-analysis](https://pubmed.ncbi.nlm.nih.gov/39119056/)).
  Adding a concrete plan cut worry by about 15 more minutes
  ([RCT](https://eprints.whiterose.ac.uk/id/eprint/235230)).
- **Design:**
  - When the app opens on or after a plan's time, the Unload screen shows one quiet card: "You planned
    to come back to: …".
  - The card offers three choices: **Done**, **New time** and **Let it rest** (reworded after review: "It's done", "Not yet", "Let it rest").
  - At most one card shows at a time. It has no count or badge, and it disappears once handled.
- **Fit:** It finishes the loop the person started themselves. It isn't a push notification.
- **Effort:** S, about 1 week.
- **Risk:** Low. A card that keeps reappearing could feel like nagging (H-14). That's why **Let it rest**
  is always an option and the card never repeats once handled.
- **RICE:** 50 × 2 × 80% ÷ 1 = **80**

### F2 "This came back" (loop detection) · Now

**Status:** built (`feat/checkin-cameback`, PRD R18), as the PM decision below narrowed it: one line
on the closing screen after a sort, never a count, never on crisis screens or the post-crisis close,
and off whenever the entry would trigger the safety check (earlier entries that would trigger it are
never quoted). Match: at least 3 shared content words and Jaccard ≥ 0.5 after normalising
(`src/domain/cameBack.ts`), over the last 200 entries. The off switch from the original design is
not built yet: with no count and one line only, it waits for the M6 usability test.

- **Problem:** Overthinkers loop, but each session starts from scratch.
- **Evidence:** Every journal competitor surfaces recurring themes: Rosebud's memory, How We Feel's
  trends and Daylio's statistics (see [benchmark](competitive-benchmark.md)). Repetitive negative
  thinking is the target of this product (see PRD).
- **Design:**
  - When a new thought closely matches an earlier one, the Sort card says: "This has come up 3 times.
    Last time, Plan helped."
  - Matching runs on the device: word overlap after removing stop-words, with no AI and no server.
  - The person can turn it off.
  - It never appears on the Help now or safety-check screens.
- **Fit:** It helps the person choose a way out faster. It doesn't score or diagnose.
- **Effort:** M, about 2 weeks.
- **Risk:** Medium.
  - Seeing "came up 7 times" could feel heavy. Wording stays neutral, and counts above 5 are shown as
    "a few times".
  - The wording needs clinical review.
- **RICE:** 60 × 2 × 70% ÷ 2 = **42**

### F3 5-4-3-2-1 grounding in Soothe · Now

- **Problem:** Soothe offers only breathing, which doesn't suit everyone. Competitors offer several
  regulation tools (How We Feel, Finch).
- **Design:**
  - After naming the feeling, the person picks **Breathe** or **Notice** (5-4-3-2-1).
  - Notice is one screen per sense, with a tap to continue, and it can be skipped at any point.
- **Evidence:** 5-4-3-2-1 is a widely taught grounding technique, but its trial evidence is limited, so
  we offer it as an option, not as a treatment.
- **Effort:** S, about 0.5 weeks.
- **Risk:** Low.
- **RICE:** 40 × 1 × 70% ÷ 0.5 = **56**

### F4 Quick capture: shortcut and share · Now · Built (R20, ADR 0013)

- **Problem:** Capture takes opening the app plus two taps. Finch's widget and DayTape's one-tap
  recording are faster.
- **Built:** shortcut to `?capture=1`; text-only GET share target; shared text is appended to the
  Unload draft (never saved until Put it down) and removed from the address; while locked it waits
  in memory until unlock.
- **Design:**
  - Add a manifest `shortcuts` entry, "Put something down", which opens Unload with focus in the box.
  - Add a `share_target`, so text shared from any app lands in a new draft.
- **Platforms:** Android Chrome and desktop support both once the app is installed. iOS support is
  unconfirmed ([Chrome docs](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target),
  [MDN](https://developer.mozilla.org/en-US/docs/Web/Manifest/Reference/share_target)).
- **Effort:** S, about 0.5 weeks.
- **Risk:** Low. Shared text is treated as untrusted plain text, which it already is.
- **RICE:** 30 × 1 × 80% ÷ 0.5 = **48**

### F5 Name your companion · Now · Built (R21)

- **Problem:** The companion is the face of Direction D, but it isn't personal yet.
- **Built:** set in Your data ("Your companion"), not on the welcome screen, so first run stays one
  button. Greets on Welcome and Unload: "Hey, it's Pebble." by day, "Pebble's here." at night.
- **Design:**
  - An optional name, set in the welcome screen or in Your data.
  - The companion uses it in its greetings: "Mo's here."
  - No outfits, needs or hunger: we are not building Finch's care loop.
- **Effort:** S, about 0.5 weeks.
- **Risk:** Very low. The companion still never appears on crisis screens.
- **RICE:** 60 × 0.5 × 60% ÷ 0.5 = **36**

### F6 Hindi interface · Next

- **Problem:** People get better outcomes from support in their dominant language. This comes from a
  Wysa study of its Spanish and English versions ([JMIR mHealth](https://mhealth.jmir.org/2025/1/e79238/XML));
  the search summary attributed it, but we haven't verified it against the full text. Wysa also
  announced a Hindi app, citing a language barrier for Hindi speakers in India
  ([Wysa](https://blogs.wysa.io/blog/wysa-news/wysa-to-develop-hindi-version-of-worlds-most-popular-mental-health-app)).
- **Design:**
  - Externalise every string and add a Hindi locale, written by a native speaker for cultural fit, not
    literally translated ([The Quint](https://www.thequint.com/news/india/indians-lag-behind-in-mental-health-talks-language-barrier-may-be-the-reason)).
  - Splitting and the safety phrase list already handle Devanagari and Hinglish input.
- **Effort:** M, about 3 weeks, mostly content and review.
- **Risk:** High for safety copy. The Hindi crisis wording must be reviewed clinically by a native
  speaker before release.
- **RICE:** 40 × 2 × 60% ÷ 3 = **16**

### F7 Worry time · Next · Built (R26)

- **Problem:** Some people worry all day. Worry postponement schedules worry into a daily window instead
  ([meta-analysis](https://pubmed.ncbi.nlm.nih.gov/39119056/)).
- **Design:**
  - An optional daily window, for example 6:00–6:15 pm.
  - Outside the window, Plan offers "Save for worry time" as a one-tap choice.
  - During the window, F1's check-in collects everything saved for it.
- **Effort:** M, about 2 weeks.
- **Risk:** Low. The evidence shows no sleep benefit, so we don't claim one
  ([RCT](https://eprints.whiterose.ac.uk/id/eprint/235230)).
- **RICE:** 40 × 2 × 70% ÷ 2 = **28**

### F8 Gentle look-back · Next · Built (R25)

- **Problem:** People can't see what has changed over time.
- **Design:**
  - A weekly view, opened by choice from History, never pushed.
  - It shows which ways out were used, the topics that went quiet, and the "Lighter than before?" yes
    answers as words.
  - No scores, charts of distress or streaks.
- **Effort:** S–M, about 1 week.
- **Risk:** Medium. A bad week could read as a failure, so the copy must be neutral.
- **RICE:** 50 × 1 × 60% ÷ 1 = **30**

### F9 Light theme · Next · Built (R27)

- **Problem:** Direction D is dark only. Some people, for example those with astigmatism, read light
  text on dark backgrounds less easily.
- **Design:** An optional light variant of D using the same tokens. Night mode stays dark.
- **Effort:** S, about 1 week.
- **Risk:** Low.
- **RICE:** 30 × 1 × 80% ÷ 1 = **24**

### F10 Edit or delete one thought · Next · Built (R24)

- **Problem:** History can change a way out or delete a whole unload, but it can't fix the text of one
  thought or remove one thought.
- **Effort:** S, about 0.5 weeks.
- **Risk:** Low. Deleting a thought gets a confirmation.
- **RICE:** 40 × 0.5 × 80% ÷ 0.5 = **32**

### F11 Summary to share with a therapist · Next

- **Problem:** Some people want to bring their notes to therapy. Stoic sells this as a premium export
  ([App Store](https://apps.apple.com/us/app/stoic/id1312926037)).
- **Design:**
  - A printable page for a chosen date range, created on the device.
  - The person reviews it before printing or saving it as a PDF.
- **Effort:** S–M, about 1 week.
- **Risk:** Medium. Once saved, the PDF leaves our protection, so the screen warns plainly before saving.
- **RICE:** 10 × 2 × 70% ÷ 1 = **14**

### F12 Thinking-trap cards · Later

- **Design:** Short optional cards on catastrophising, mind-reading and similar patterns, offered after a
  thought is sorted.
- **Effort:** M.
- **Risk:** Medium. Labels can feel like judgement.
- **RICE:** 40 × 1 × 50% ÷ 1.5 = **13**

### F13 On-device transcription · Later

- **Problem:** Chrome and Safari speech recognition sends audio to Google or Apple (ADR 0006).
- **Design:** Run Whisper in the browser instead.
- **Cost:** A download of tens of megabytes, slow on mid-range phones, and `'wasm-unsafe-eval'` would
  have to be added to the CSP.
- **Effort:** L.
- **RICE:** 30 × 1 × 50% ÷ 4 = **3.75**

### F14 Opt-in AI splitting · Later

- **Problem:** Rule-based splitting is imperfect on long rambles.
- **Design:** An opt-in, text-only call to a provider that doesn't train on inputs.
- **Cost:** Thoughts would leave the device for the first time, which makes us a data fiduciary under
  India's DPDP Act.
- **Requirements:** A new ADR, a DPIA, consent, and a free-tier dependency. Build only if testing shows
  splitting is a real pain.
- **Effort:** M.
- **RICE:** 30 × 1 × 50% ÷ 3 = **5**

## RICE summary

| #   | Feature                    | RICE | Effort | Decision |
| --- | -------------------------- | ---- | ------ | -------- |
| F1  | Plan check-in              | 80   | S      | Now      |
| F3  | 5-4-3-2-1 grounding        | 56   | S      | Now      |
| F4  | Quick capture              | 48   | S      | Now      |
| F2  | This came back             | 42   | M      | Now      |
| F5  | Name your companion        | 36   | S      | Now      |
| F10 | Edit or delete one thought | 32   | S      | Next     |
| F8  | Gentle look-back           | 30   | S–M    | Next     |
| F7  | Worry time                 | 28   | M      | Next     |
| F9  | Light theme                | 24   | S      | Next     |
| F6  | Hindi interface            | 16   | M      | Next     |
| F11 | Therapist summary          | 14   | S–M    | Next     |
| F12 | Thinking-trap cards        | 13   | M      | Later    |
| F14 | Opt-in AI splitting        | 5    | M      | Later    |
| F13 | On-device transcription    | 3.75 | L      | Later    |

Hindi scores low on RICE because its effort is high, but its strategic value in India is higher than the
score shows. It should be the first "Next" item once native-speaker and clinical reviewers are lined up.

## Deliberately not building

| Not building                        | Why                                                                                                                                                                                                  |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open-ended AI chat companion        | Invites reassurance loops, costs money per message, and sends thoughts to third parties                                                                                                              |
| Streaks, points, badges, pet needs  | Guilt for overloaded people; we don't trust gamification to build lasting motivation ([Pratt IxD](https://ixd.prattsi.org/2026/02/design-critique-finch-self-care-pet-ios-app/))                     |
| Push notifications from a server    | Needs a server and its costs; repeated prompts read as invasive ([App Store review](https://apps.apple.com/app/id1482581097))                                                                        |
| Accounts and cloud sync             | Breach risk, DPDP duties and running costs; encrypted backup covers moving phones                                                                                                                    |
| Analytics or crash-reporting SDKs   | The sector's main privacy failure ([Mozilla](https://www.mozillafoundation.org/en/blog/shady-mental-health-apps-inch-toward-privacy-and-security-improvements-but-many-still-siphon-personal-data/)) |
| Mood scores, risk scores, diagnoses | Clinically unsafe (NICE NG225) and would make us a medical device                                                                                                                                    |
| Community feeds                     | Comparison and moderation risk; out of scope for a short exit                                                                                                                                        |
| Health-data integrations            | Native-only, and more personal data than the job needs                                                                                                                                               |

## PM decision (2026-12-16)

Approved for the first release after the Direction D redesign and the release review, in this order:

| #   | Feature                       | Decision notes                                                                                                                                                                                                                                                         |
| --- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Plan check-in                 | Approved. No server: the check-in appears in the app the first time it is opened after the planned time, plus the existing optional calendar file. One quiet card: Done / New time / Let it rest. Never stacks more than one card at a time; never counts missed ones. |
| 2   | 5-4-3-2-1 grounding in Soothe | Approved. Offered beside breathing; each step skippable; works fully offline; reduced-motion friendly.                                                                                                                                                                 |
| 3   | Quick capture                 | Approved. Manifest shortcut "Put something down" and an Android share target (GET, text only) that lands in the draft, never saved without the person pressing Put it down.                                                                                            |
| 4   | "This came back"              | Approved with care: on-device word overlap only; shown after sorting as one gentle line with what helped last time; never a count, never on crisis screens; off when the thought triggered the safety check.                                                           |
| 5   | Name your companion           | Approved. Optional name in Your data; used in greetings only, never on Help now, the safety check or the lock screen.                                                                                                                                                  |

Deferred to Next, unchanged: edit or delete one thought (pulled forward if the release review finds it blocks people), gentle look-back, worry time, light theme, Hindi UI (after native-speaker clinical review of crisis wording), therapist summary.

The not-to-build list above is adopted as product policy.

Status (2026-12-17): 3 Quick capture and 5 Name your companion are built on `feat/capture-name`
(R20, R21).

Status (2026-12-25): the "Next" list is built in score order: F10 (R24), F8 (R25), F7 (R26) and F9
(R27). Two choices differ from the drafts above. Worry time stays open for an hour, not 15 minutes,
so being late doesn't mean missing it; and the look-back leaves out "Not really" answers and entries
with crisis words, so a hard week never reads as a failure. F6 Hindi still waits for a native speaker
and a clinician to review the crisis wording. F11 to F14 are not planned.

Status (2026-12-29): outside this list, at the owner's request: a place to play with the companion (R28,
[ADR 0016](../adr/0016-play-with-the-companion.md)) and a clearer first run (R29,
[review](../design/first-user-review.md)). Then a [psychology audit](../design/psychology.md) of the whole
journey, and what it led to: steps that follow through (R30), "Pretend it's mine" (R31) and an honest,
warmer ending (R32).

Status (2026-12-30): no new feature, but a round of trying to break the app
([ADR 0018](../adr/0018-when-something-breaks.md), [review](../quality/reviews/when-something-breaks.md)).
Everything on this list that we can build is built. What is left needs people: a clinician, five testers, a
native Hindi speaker, and the owner's settings in the [readiness report](../quality/release-readiness.md).
