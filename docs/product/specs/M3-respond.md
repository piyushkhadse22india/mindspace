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
- No reminders and no "undone" tracking: unfinished steps never come back as guilt (hazard H-14).

## Plan: park it with a time

- Prompt: "When will you come back to this?"
- Quick picks, computed in local time from the moment the screen opens:

| Pick             | Time                                                      |
| ---------------- | --------------------------------------------------------- |
| This evening     | Today 19:00; if that has passed, tomorrow 19:00           |
| Tomorrow morning | Tomorrow 09:00                                            |
| This weekend     | Next Saturday 10:00 (today if it's Saturday before 10:00) |
| Pick a time      | Any future date and time                                  |

- **Add to calendar** downloads a standard `.ics` file (RFC 5545). Its title is always
  "Mindspace: come back to a thought". The thought's text is **not** put in the file, because
  calendars sync to other services (hazard H-13).

## Soothe: name it, then breathe

- "What are you feeling?" One tap from twelve words (anxious, overwhelmed, scared, sad, lonely,
  angry, frustrated, ashamed, guilty, hurt, numb, tired), or **Skip**. Naming a feeling is affect
  labelling; it eases reactivity in the moment and is not presented as a cure.
- 60 seconds of paced breathing: in for 4 seconds, out for 6 (six breaths a minute). A circle grows
  and shrinks; with reduced motion only the words change. "Stop if you feel dizzy." Stop any time.

## Release: step back from the thought

- Shows the thought as "I'm noticing the thought that…" (decentering: a thought is an event in the
  mind, not a fact).
- **Let it rest** files it away. No further prompts.

## Data

Stored on the thought: `step`, `stepDone`, `plannedFor` (indexed, for the Later list in M4),
`feeling`, `breathed`, `respondedAt`. Schema v3 with an upgrade that fills these with `null` on
existing thoughts.

## Acceptance criteria

- Each way out shows its step after choosing it; **Not now** moves on and saves nothing.
- Quick-pick times: unit tests around each boundary (19:00, Saturday 10:00, month and year ends).
- `.ics`: valid structure, UTC times, CRLF line endings, escaped text, no thought text.
- Breathing: phase and seconds left are a pure function of elapsed time, with tests.
- v2 → v3 migration test keeps thoughts and adds the new fields as `null`.
- axe clean on all four steps, light and dark.
