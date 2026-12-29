# 0014: A companion you can touch, built as a real button

Date: 2026-12-25 · Status: Accepted; settling changed and play added by [0016](0016-play-with-the-companion.md)

## Context

The companion was a picture. People poke friendly faces, and a face that answers makes the app warmer
(R22, `docs/product/specs/ui-upgrade.md`). But a face that rewards poking can become a fidget toy or a
pet that needs something, which is the last thing an overthinker needs. It also sits right above the
box people write in.

## Decision

- **A native `<button>`** (`src/components/TouchCompanion.tsx`) around the drawing, which stays
  hidden from assistive technology. The browser then gives us the tab stop, Enter and Space, the
  focus ring and the role; we add a name ("Say hello to Pebble") and one short announcement, once
  while the app is open. A drawing with touch handlers would shut out keyboards and screen readers.
- **What it does is a pure state machine** (`src/domain/companionTouch.ts`): it takes the time and
  says which pose, face and glow to show. CSS (`src/styles/companion.css`) only plays it. A tap
  squashes it and it springs back, with one of four small gestures in a fixed order; a sideways
  stroke makes it lean; where offered, holding it breathes along (in 4 s, out 6 s, at most 60 s).
- **It settles.** Five taps in 4 s close its eyes and cut its movement to a third for 10 s, and it
  stops vibrating. Tapping on neither wakes it nor lengthens this. Fidget apps reward more tapping
  with more reaction; this does the opposite, so there is nothing to chase: no counts, streaks,
  unlocks, random or rare reactions.
- **It never gets in the way.** Touching it leaves focus, and so the phone's keyboard, in the text
  box. Scrolling and zooming always win over a stroke. With reduced motion only the face and glow
  change. "Touch the companion" in Your data turns it back into a still drawing outside the tab
  order.
- **Where it never appears:** Help now, the safety check, the close after a crisis, and the lock
  screen (there only as a still, sleeping drawing). Once the safety question has come up, Unload
  shows the still drawing too. In Soothe the pebble guides the breath, so touching it does nothing.

## Consequences

- **We claim no benefit for anxiety.** We found no study of stroking or tapping a character on a
  phone. It is there for warmth, and no text in the app or its marketing may say more than that.
  Paced breathing has some support, in short studies with physical devices.
- Screens use `<TouchCompanion>` where touch is welcome and `<Companion>` everywhere else. Adding it
  to a screen about a crisis is a safety change, not a styling one.
- One more setting, stored on the device (`companionTouch`), cleared by "Delete everything".
- Vibration stays opt-in and goes through `tap()` in `src/lib/haptics.ts`.
- One more tab stop on the screens that have it. Beside a heading or a suggestion it comes first in
  the page, though drawn on the right, so the first Tab from the heading still goes to the content.
  Where it is part of the content (Saved, Soothe's two choices, the stream in Release) it comes in
  reading order.
