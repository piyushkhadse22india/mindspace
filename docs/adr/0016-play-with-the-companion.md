# 0016: A place to play with the companion

Date: 2026-12-29 · Status: Accepted · Changes [0014](0014-touchable-companion.md)

## Context

The owner says people like the companion and want to play with it more. ADR 0014 kept it to four small
gestures and made it close its eyes for 10 s after five quick taps. That protected people from a pet that
needs something, but it also stopped anyone who was simply having fun, and nothing said that it could be
touched at all.

## Decision

- **Playing has a screen of its own** (`#play`, `src/features/play/`), so it can be generous there and
  stay out of the way everywhere else. Pat, tickle, stretch and blow bubbles; dress it with a leaf,
  flower, scarf or hat.
- **It is offered only to someone who touches the companion.** On Unload and Saved the first touch turns one line
  of words into "Play with me for a bit"; writing takes it back. Settings has a permanent way in. Welcome
  says once that it can be poked.
- **The rules of 0014 stay: no needs, points, counts, streaks, unlocks, or rare or random reactions.** Everything is
  there from the start, bubbles come in the same round each time, and the same touch gets the same
  answer. Only what it wears is stored; that someone played, when or how long is not.
- **What changes from 0014:** elsewhere it now settles after eight quick taps, not five, and for 4 s, not 10. On the play screen it doesn't settle: there, playing is the point.
- **Never after the safety question.** From then on the app offers no play until it is opened again, nor
  while an entry still has the question to come, nor beside words that will bring it. The address
  `#play` then opens the start, and is taken out of the address so a reload can't bring it back. It
  isn't offered at night; opened from Settings then, the companion is sleepy.
- **Leaving is the same as Back.** "Done" steps back in the browser's history, so no play page is left
  behind to come back to by accident.
- **How it moves.** What happens is worked out by pure functions (`src/domain/companionPlay.ts`): a pull that gives
  less the further it goes, and a damped spring in fixed steps, so it feels the same at any frame rate.
  The drag writes to the element directly and never waits for React. No animation library.

## Consequences

- Everything a finger can do by dragging has a button too (WCAG 2.5.7), announced in words. Popping a
  bubble is for the pointer only: it does nothing that isn't there without it, and bubbles leave by
  themselves.
- With reduced motion its body never moves: face, glow and gaze answer, and bubbles appear in the air.
- On the pebble itself the play screen doesn't scroll; around it, it does.
- We still claim no benefit for anxiety. It is there because it is nice.
- New hazard H-29: playing as a way to avoid, or something soothing offered in place of help.
