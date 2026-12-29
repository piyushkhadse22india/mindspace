# 0017: One field for the words of any step

Date: 2026-12-29 · Status: Accepted

## Context

A thought had one free-text answer, `step`: the small step in Act. R30 and R31 add two more: what a plan
starts with, and what the person would tell a friend about a thought they let go. The
[psychology audit](../design/psychology.md) explains why.

## Decision

- **`step` holds the person's words for whichever way out they chose.** A thought has one way out, and
  choosing another clears its step, so the three never meet. `outcome` says how to read it: "Step",
  "Start with" or "You'd tell a friend" in History.
- **No new field and no new schema version.** `step` is already sealed by the app lock, in backups, found
  by History's search and part of the shared safety rule (`entryNeedsSafetyCheck`). A new field would
  have had to be added to all four, and forgetting one would have been a privacy or safety hole.
- **`stepDone` keeps its meanings:** the small step was done (Act), the thought was let go (Release).
  What someone tells a friend is saved when they say it, without marking the thought as let go.
- **Words in a step get the safety question at once.** The three steps save through one function
  (`src/features/respond/saveWords.ts`), and any later one must use it too. It asks even when saving
  failed.
- **Where "Pretend it's mine" is open lives in the flow,** as Soothe's place does, so the browser's Back
  steps through it and Help now returns to it with the words still there.

## Consequences

- An older version of the app reading a new backup shows a plan's first step as "Step: …". Nothing breaks.
- 200 characters is the limit for all three. That is enough for a sentence or two to a friend.
- Anything that quotes `step` has to look at `outcome` first. Look back quotes only finished small steps.
