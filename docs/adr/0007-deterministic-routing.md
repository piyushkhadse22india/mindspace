# 0007: Deterministic, explainable routing before any AI

Date: 2026-12-16 · Status: Accepted

## Context

Each thought needs a suggested way out: Act, Plan, Soothe or Release. A language model could guess
from the text, but it would cost money or a large download, send private text off the device, and
produce suggestions nobody can explain or test.

## Decision

The suggestion comes from two answers the person gives (can you influence it; then timing or feeling
strength), through a fixed table in `src/domain/routing.ts`. Splitting a dump into thoughts uses
rules in `src/domain/split.ts`. Both are pure functions with full test coverage. The person can
always change the result.

## Consequences

- Free, private, instant and explainable; every case is testable.
- Splitting unpunctuated dictation is imperfect, so editing, joining and splitting cards is a
  first-class part of the screen.
- Opt-in AI splitting can be added later behind the same interface without changing the screens.
