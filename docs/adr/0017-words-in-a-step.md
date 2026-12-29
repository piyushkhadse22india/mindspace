# 0017: One field for the words of any step

Date: 2026-12-29 · Status: Accepted

## Context

A thought had one free-text answer, `step`: the small step in Act. R30 and R31 add two more: what a plan
starts with, and what the person would tell a friend about a thought they let go. The
[psychology audit](../design/psychology.md) explains why.

## Decision

- **`step` holds the person's words for whichever way out they chose,** and a small new field, `stepFor`,
  notes which one that was. Choosing a way out while sorting clears both. Changing it later in History
  doesn't: words are never deleted by a change of mind, and never change their meaning either. What someone
  would tell a friend is still that when the thought becomes an Act.
- **Read the words through `ownStep`** (`src/domain/step.ts`): it gives them only when they belong to the
  way out the thought has now. Saved, the plan's return and Look back use it, so a let-go thought's words can't
  come back as a small step that was done (H-26). History names them by `stepFor`.
- **No new field for the words, and no new schema version.** `step` is already sealed by the app lock, in
  backups, found by History's search and part of the shared safety rule (`entryNeedsSafetyCheck`). A second
  field for words would have had to be added to all four, and forgetting one would have been a privacy or safety
  hole. `stepFor` is optional and holds no words; a thought without it is an Act step, or a bare "let go".
- **`stepDone` keeps its meanings:** the small step was done (Act), the thought was let go (Release).
  What someone tells a friend is saved when they say it, without marking the thought as let go.
- **Words in a step get the safety question at once.** The three steps save through one function
  (`src/features/respond/saveWords.ts`), and any later one must use it too. It asks even when saving
  failed.
- **What is typed and what was said are kept apart.** The box holds a draft; the companion shows only what
  was kept. The first version showed the draft, and so could say crisis words back to the person without
  the question (review finding REV6-1). Leaving the box, by its buttons, the browser's Back, History or
  Settings, keeps what is in it, through the same function (`ReleaseStep`, `useUnkeptWords`). Help now
  is left alone: it comes back to the box, and nothing may stand in front of it. A reload loses the draft.
- **Where "Pretend it's mine" is open lives in the flow,** as Soothe's place does, so the browser's Back
  steps through it and Help now returns to it with the words still there.

## Consequences

- An older version of the app reading a new backup shows a plan's first step as "Step: …". Nothing breaks.
- 200 characters is the limit for all three. That is enough for a sentence or two to a friend.
- Longer pasted words stay in the field, which says that they don't fit: cutting them silently could cut
  what the safety check looks for.
