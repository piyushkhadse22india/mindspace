# Mindspace product requirements

Status: living document · Owner: product · Last updated: 2026-12-15

## Problem

Overthinkers replay the same worries, often late at night. Writing things down helps only when it
leads somewhere: unstructured venting has inconsistent effects, and continuing to worry can make
problem-solving worse. Existing apps either track mood, offer long exercise libraries, or provide an
open-ended AI chat that can turn into another place to loop.

## Who it is for

**Primary: the late-night looper.** 18–35, student or early-career, in India first. Their mind
races at bedtime about work, relationships and the future. They want relief in minutes, not a
therapy programme, and they are wary of who reads what they write.

Not for: people in crisis (we route them to humans), or people looking for diagnosis or treatment.

## Job to be done

> When my head is full of looping thoughts, help me get them out, decide what each one needs, and
> put them down, so I can stop carrying them.

## Product principles

Each is grounded in the research summarised in the plan; changes need a reason of the same weight.

1. **A short exit, not a destination.** Target 2–4 minutes from open to close. We never optimise
   for time in app, streaks or daily active use.
2. **One thing at a time.** One thought and one main action per screen.
3. **Every thought gets an outcome.** Act, Plan, Soothe or Release, always changeable by the person.
4. **Deliberate closure.** Sessions end on "Saved. You don't need to hold this right now."
5. **Private by default.** Data stays on the device. No accounts, analytics or trackers.
6. **Safety beats features.** Help now is one tap from every screen and stops all analysis.
7. **Honest claims.** Mindspace helps organise thoughts. It does not diagnose, treat or prevent.

## Scope: version 1 (milestones M1–M6, see roadmap)

| ID  | Requirement                   | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                                           | Milestone |
| --- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| R1  | Unload by typing              | Text box takes up to 20,000 characters; empty or whitespace-only can't be saved                                                                                                                                                                                                                                                                                                               | M1 ✅     |
| R2  | Unload by voice               | Browser speech recognition after an informed-consent notice; declining leaves typing intact                                                                                                                                                                                                                                                                                                   | M1 ✅     |
| R3  | Never lose words              | Draft saved locally within 400 ms, and immediately when the app is hidden or the screen closes                                                                                                                                                                                                                                                                                                | M1 ✅     |
| R4  | Deliberate close              | After saving, a closing screen that ends it: no further suggestions, except small steps the person wrote themselves and hasn't done yet (R30)                                                                                                                                                                                                                                                 | M1 ✅     |
| R5  | Help now                      | Reachable from every screen and by `#help` link; Tele-MANAS and 112 as tel: links and text                                                                                                                                                                                                                                                                                                    | M1 ✅     |
| R6  | Thought cards                 | A dump splits into one card per thought; merge and split by tap                                                                                                                                                                                                                                                                                                                               | M2 ✅     |
| R7  | One at a time                 | One card on screen with one primary action                                                                                                                                                                                                                                                                                                                                                    | M2 ✅     |
| R8  | Two-tap routing               | Influence (yes / a little / no), then timing or feeling strength, suggests an outcome; editable                                                                                                                                                                                                                                                                                               | M2 ✅     |
| R9  | Outcome screens               | Act, Plan (with time), Soothe (feeling word + 60 s breathing), Release (decentering)                                                                                                                                                                                                                                                                                                          | M3 ✅     |
| R10 | History                       | Find past thoughts by word; plain list                                                                                                                                                                                                                                                                                                                                                        | M4 ✅     |
| R11 | Backup                        | Export and restore an encrypted backup file                                                                                                                                                                                                                                                                                                                                                   | M4 ✅     |
| R12 | Night mode                    | Dim, capture-only; sorting waits until morning                                                                                                                                                                                                                                                                                                                                                | M4 ✅     |
| R13 | Safety plan                   | Trusted contact and three things that help, shown in Help now                                                                                                                                                                                                                                                                                                                                 | M5 ✅     |
| R14 | Installable, offline          | Web app manifest and service worker; works with no network                                                                                                                                                                                                                                                                                                                                    | M5 ✅     |
| R15 | App lock                      | Passcode, data encrypted at rest with a key derived from it                                                                                                                                                                                                                                                                                                                                   | M5 ✅     |
| R16 | Lighter check                 | After a completed sort, an optional one-tap "Lighter than before?" stored on the unload, on the device only; shown in History                                                                                                                                                                                                                                                                 | M5 ✅     |
| R17 | Plan check-in                 | Once a plan's time has passed, Unload (daytime, unlocked) shows one card below the box, the most recent first: It's done, Not yet or Let it rest, with Undo; not repeated for three hours, at most three days; no count; never required; never for an entry that would trigger the safety check                                                                                               | F1 ✅     |
| R18 | This came back                | After a sort, one line when a closely matching earlier thought ended lighter: the way out that helped, never a quote or a count; on-device word overlap; off with the safety check                                                                                                                                                                                                            | F2 ✅     |
| R19 | Grounding in Soothe           | Soothe offers 5-4-3-2-1 ("Notice what's around you") beside breathing: a sense per screen, skippable, Stop any time, offline; shown in History                                                                                                                                                                                                                                                | F3 ✅     |
| R20 | Quick capture                 | Shortcut opens Unload ready to type; shared text joins the draft, unsaved until Put it down, removable in one tap; never in an address or sent to the host; waits for unlock (F4)                                                                                                                                                                                                             | Rel 1 ✅  |
| R21 | Name your companion           | Optional name (≤ 20 letters) in Settings; greets on Welcome and Unload only, never on crisis or lock screens (F5)                                                                                                                                                                                                                                                                             | Rel 1 ✅  |
| R22 | Touchable companion           | The pebble answers taps, strokes and, on Saved, a press and hold that breathes with you; by keyboard too; settles when tapped a lot; can be switched off; never on crisis or lock screens ([spec](specs/ui-upgrade.md))                                                                                                                                                                       | Rel 2 ✅  |
| R23 | Calmer interface              | Finishing buttons in thumb reach on every step; answered questions fold away; Soothe in two steps; a real ending on Saved; lists instead of forms in Separate, History and Settings ([spec](specs/ui-upgrade.md))                                                                                                                                                                             | Rel 2 ✅  |
| R24 | Correct or delete one thought | In History: edit the words of one thought, or delete it after a question that quotes it; the rest of the entry stays; words are sealed by the app lock; new crisis words bring the safety question (F10)                                                                                                                                                                                      | Rel 3 ✅  |
| R25 | Gentle look-back              | Opened by choice from History: the last seven days in words. What was finished, how you looked after yourself, which days felt lighter, what has gone quiet. No scores, counts, charts or comparison; never quotes a let-go thought or anything that would trigger the safety check (F8)                                                                                                      | Rel 3 ✅  |
| R26 | Worry time                    | One optional time a day, 6 am to 9 pm, off by default. Plan then offers it first, in one tap; a new time takes along what was left for the old one; for an hour from that time Unload goes through due plans one by one, as asked, to a clear end. No list, count or notification; a daily calendar reminder on request that never mentions worry; no claim about sleep (F7)                  | Rel 3 ✅  |
| R27 | Light theme                   | Appearance in Settings: Dark (default), Light, Match device. Same contrast rules; night hours are dark on every screen; no dark flash on opening (F9)                                                                                                                                                                                                                                         | Rel 3 ✅  |
| R28 | Play with the companion       | A screen of its own: pat, tickle, stretch, bubbles and four things to wear. Offered on Unload and Saved once the companion is touched, and in Settings; never at night unasked, never once the safety question has come up. Nothing to win, count, unlock or miss; only what it wears is stored ([ADR 0016](../adr/0016-play-with-the-companion.md))                                          | Rel 4 ✅  |
| R29 | Clearer first run             | Sorting has a way out on every card ("Finish later"); Separate says what comes next and "Save without sorting"; "Your data" is now "Settings"; the thought card is only as big as its words ([review](../design/first-user-review.md))                                                                                                                                                        | Rel 4 ✅  |
| R30 | Steps that follow through     | Plan also asks what to start with (optional) and brings it back with the plan; a small step not done yet can be ticked on Saved, under "If you feel like it now:", and is brought up nowhere else, nor at night; "A little" gets questions about the part that is yours. Words about suicide or self-harm in any step bring the safety question at once ([evidence](../design/psychology.md)) | Rel 5 ✅  |
| R31 | "Pretend it's mine"           | In Release, the companion can borrow the thought and ask what you would tell a friend, then shows you your own words, once they were kept. Optional, says it is pretend, never says your words as its own; not for a feeling that is strong, and never once the safety question has come up ([ADR 0017](../adr/0017-words-in-a-step.md))                                                      | Rel 5 ✅  |
| R32 | An honest, warmer ending      | Release says a thought may float back and that this is normal; on Saved the companion settles on the folded page                                                                                                                                                                                                                                                                              | Rel 5 ✅  |

## Non-goals for version 1

AI chat companion; streaks, points or badges; push notifications by default; risk scores; large
exercise library; cloud sync; accounts; health-data integrations; any claim to treat a condition.

## How we will know it works

No analytics leave the device, so evidence comes from moderated testing and opt-in, on-device signals.

| Signal (HEART) | Measure                                                                                  | Target for M6 test |
| -------------- | ---------------------------------------------------------------------------------------- | ------------------ |
| Happiness      | One-tap "Lighter than before?" after closing (stored locally, shared only by the tester) | ≥ 60% yes          |
| Task success   | Sessions that reach the closing screen                                                   | ≥ 80%              |
| Task success   | Median time from open to close                                                           | 2–4 minutes        |
| Adoption       | Testers who return unprompted within 7 days                                              | ≥ 3 of 5           |
| Safety         | Testers who can find Help now within 10 seconds                                          | 5 of 5             |

## Open questions

- Which clinician will review crisis wording and the hazard log before public launch?
- Licence for the code (open source or not)?
- Languages after English: Hindi first?
