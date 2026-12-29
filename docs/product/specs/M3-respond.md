# M3 spec: Respond

Requirement R9 in the [PRD](../PRD.md). Status: built in `feat/m3-respond`.

## Flow

After a thought gets its way out on the Sort screen, one short step for that way out follows, then
the next thought. Every step has **Not now**, which moves on without saving anything: an exhausted
person must never be stuck (PRD principle 1).

```
Sort card ──choose──▶ Act | Plan | Soothe | Release ──done / Not now──▶ next card … ──▶ Closed
```

Target: the whole session still fits in 2–4 minutes. Each step is one screen with one main button.

## Act: one small step

- Prompt: "What's one small step you could take in the next two minutes?"
- One text field (max 200 characters) and **Save step**. Optional "I've already done it" checkbox.
- After "A little" the prompt is "Which part is yours? One small step on it, in the next two minutes:"
  (R30).
- No reminders and no list of unfinished steps (hazard H-14). A step that isn't done can be ticked on Saved,
  under "If you feel like it now:", and is brought up nowhere else (R30).

## Plan: park it with a time

- Prompt: "When will you come back to this?" After "A little": "…to your part of this?"
- Quick picks, computed in local time from the moment the screen opens:

| Pick             | Time                                                      |
| ---------------- | --------------------------------------------------------- |
| This evening     | Today 19:00; if that has passed, tomorrow 19:00           |
| Tomorrow morning | Tomorrow 09:00                                            |
| This weekend     | Next Saturday 10:00 (today if it's Saturday before 10:00) |
| Pick a time      | Any future date and time                                  |

- Once there is a time: "When it's time, I'll start with… (optional)" (R30). It comes back with the plan.
  Not asked for worry time.
- **Add to calendar** downloads a standard `.ics` file (RFC 5545). Its title is always
  "Mindspace: come back to a thought". The thought's text is **not** put in the file, because
  calendars sync to other services (hazard H-13).

## Soothe: name it, then settle

Two small screens (R23), with the browser's Back moving between them:

1. **"What are you feeling?"** One tap on one of twelve words (anxious, overwhelmed, scared, sad,
   lonely, angry, frustrated, ashamed, guilty, hurt, numb, tired) or **Not sure** moves on. Naming a
   feeling is affect labelling; it eases reactivity in the moment and is not presented as a cure.
2. **"Now let your body settle"** Two equal choices, same size and colour, neither the default:
   **Breathe for a minute** and **Notice what's around you** (added in F3, PRD R19). Below them,
   one way on: **Finish here** once something was named or tried, which saves it; until then **Skip
   this step**, which saves nothing.

**Stop** and Back in either exercise return to screen 2.

- **Breathe:** 60 seconds of paced breathing: in for 4 seconds, out for 6 (six breaths a minute).
  A 200 px companion grows and shrinks inside a thin ring that fills over the minute; there is no
  countdown. With reduced motion only the words change, and the ring moves on once per breath.
  "Stop if you feel dizzy." Stop any time.
- **Notice what's around you:** 5-4-3-2-1, below.
- One response holds one exercise. If both were tried, a finished one is kept over a stopped one,
  and breathing over grounding when both ended the same way.

### Notice what's around you: 5-4-3-2-1 (F3)

A widely taught grounding exercise that moves attention to the senses, counting down. Our wording
follows the common form (5 see, 4 touch or feel, 3 hear, 2 smell, 1 taste) from
[University of Rochester Medical Center](https://www.urmc.rochester.edu/behavioral-health-partners/bhp-blog/april-2018/5-4-3-2-1-coping-technique-for-anxiety)
and [Cleveland Clinic](https://health.clevelandclinic.org/54321-grounding-technique), in plainer,
gentler words. Its trial evidence is limited, so it is offered as an option, never as a treatment.

| Step | Heading                | Guidance                                                             |
| ---- | ---------------------- | -------------------------------------------------------------------- |
| 1    | 5 things you can see   | Look around slowly. Small things count: a light, a corner, a colour. |
| 2    | 4 things you can feel  | Your feet on the floor, your clothes, the air on your skin.          |
| 3    | 3 things you can hear  | Near or far. A fan, a car outside, your own breathing.               |
| 4    | 2 things you can smell | If nothing comes, notice the air, or think of a smell you like.      |
| 5    | 1 thing you can taste  | Whatever is in your mouth now, or a taste you like.                  |

- One step per screen: the number large (decorative; the heading carries it), one line of
  guidance, and optional tap-to-count dots, one per thing (toggle buttons, 48 px, no typing).
- **Next** (**Done** on the last), **Skip this one**, and **Stop** on every screen. No timers:
  nothing moves on by itself (WCAG 2.2.1). A second press within 350 ms is ignored, so a double tap
  never skips a sense. Works fully offline.
- Focus moves to each step's heading; a polite live region says "Step n of 5".
- The thought is not shown while grounding: the point is the room, not the worry. The companion
  stays `calm` beside the heading; reduced motion stops all movement.
- Saved when the person finishes, or with **Finish here** after stopping. `grounded` is **true** when they reached the end and
  noticed at least one sense, **false** when they stopped early or skipped all five. What they
  noticed is never asked for or stored.
- History shows "Grounded with 5-4-3-2-1" in the thought's details line.

## Release: step back from the thought

- Shows the thought as "I'm noticing the thought that…" (decentering: a thought is an event in the
  mind). It no longer says "not a fact": a real loss is one (R32).
- The companion offers "What would you tell a friend?" (R31, [ADR 0017](../../adr/0017-words-in-a-step.md)).
- The thought rides a leaf on a night stream that runs on behind the docked button. **Release it**
  saves, and the leaf drifts off while the companion watches. When it has gone, the companion closes
  its eyes and the words become "Off it goes." **Continue** is there from the start of the drift.

## Data

Stored on the thought: `step`, `stepDone`, `stepFor` ([ADR 0017](../../adr/0017-words-in-a-step.md)), `plannedFor` (indexed, for the Later list in M4),
`feeling`, `breathed`, `respondedAt`. Schema v3 with an upgrade that fills these with `null` on
existing thoughts.

F3 adds `grounded: boolean | null` (optional, unindexed, so no new schema version; older thoughts
simply lack it and read as not grounded). A Soothe response sets either `breathed` or `grounded`,
never both. Backups carry it as an optional field, so backups made before F3 still restore.

## Acceptance criteria

- Each way out shows its step after choosing it; **Not now** moves on and saves nothing.
- Quick-pick times: unit tests around each boundary (19:00, Saturday 10:00, month and year ends).
- `.ics`: valid structure, UTC times, CRLF line endings, escaped text, no thought text.
- Breathing: the phase and the ring's progress are pure functions of elapsed time, with tests.
- Grounding: the step model (`src/domain/grounding.ts`) is a pure reducer with tests; component
  tests cover the full walk, Skip, Stop, save and a failed save; backup round trip with and
  without `grounded`; e2e journey with axe, keyboard only, offline and reduced motion.
- v2 → v3 migration test keeps thoughts and adds the new fields as `null`.
- axe clean on all four steps, light and dark.
