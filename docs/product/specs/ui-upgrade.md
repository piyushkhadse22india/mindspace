# Spec: a companion you can touch, and a calmer interface (R22, R23)

Date: 2026-12-25. Decided by the product manager from three inputs: a benchmark of the best
wellbeing apps, an audit of every Mindspace screen, and the independent review of R17–R21.

## How ideas were scored

Each idea is scored from 1 to 5 on seven questions. The weights reflect what an overthinker needs:
relief and safety come before delight. The score is out of 100. An idea scoring 70 or more is
built, unless its safety or access score is 2 or lower, which rules it out whatever the total.

| Question                                                           | Weight |
| ------------------------------------------------------------------ | -----: |
| Relief: does it make a busy mind lighter?                          |     25 |
| Safety: no guilt, no compulsion, no fuel for rumination            |     20 |
| Ease: fewer things to read, decide or reach                        |     15 |
| Delight: warmth and craft                                          |     15 |
| Access: works by keyboard, screen reader, one hand, without motion |     10 |
| Effort: 5 is small                                                 |     10 |
| Evidence: how well studies support it                              |      5 |

The scores are one product manager's judgement, not measurements. Testing with real people
(docs/product/release-checklist.md) can overturn any of them.

### The companion

| Rank | Idea                                                                | Idea from               | Relief | Safety | Ease | Delight | Access | Evidence | Effort | **Score** | Decision                                       |
| ---: | ------------------------------------------------------------------- | ----------------------- | -----: | -----: | ---: | ------: | -----: | -------: | -----: | --------: | ---------------------------------------------- |
|    1 | Squish hello: a tap squashes it, it springs back and smiles (C1)    | Finch, Not Boring       |      3 |      5 |    5 |       5 |      5 |        2 |      5 |    **87** | Build                                          |
|    2 | Settles with you: many quick taps make it calmer, not livelier (C3) | Reverse of fidget apps  |      4 |      5 |    4 |       3 |      5 |        2 |      5 |    **83** | Build                                          |
|    3 | Press and hold: it breathes with you, in 4 s, out 6 s (C5)          | Apple Watch, Headspace  |      5 |      4 |    4 |       4 |      4 |        4 |      3 |    **83** | Build                                          |
|    4 | A small fixed set of reactions: smile, slow blink, lean, hop (C2)   | Duolingo                |      3 |      4 |    5 |       5 |      5 |        1 |      5 |    **82** | Build                                          |
|    5 | Watches the leaf float away on Release (C10)                        | Headspace scenes        |      3 |      5 |    4 |       4 |      5 |        1 |      5 |    **80** | Build                                          |
|    6 | Listens: looks down at your words while you write (C7)              | Duolingo's Lily         |      3 |      4 |    5 |       4 |      5 |        1 |      5 |    **79** | Build                                          |
|    7 | Stroke it: it closes its eyes and leans into your finger (C4)       | Finch, breathing robots |      3 |      5 |    4 |       5 |      4 |        2 |      3 |    **78** | Build                                          |
|    8 | Tuck in at night: a sleepy smile, the glow dims as you hold (C11)   | Tamagotchi lights-out   |      3 |      4 |    4 |       4 |      5 |        1 |      5 |    **76** | Build                                          |
|    9 | A switch that makes it still (C13)                                  | How We Feel             |      3 |      5 |    4 |       2 |      5 |        3 |      5 |    **76** | Build                                          |
|   10 | Nods as you put a thought down (C8)                                 | Not Boring              |      2 |      5 |    3 |       3 |      5 |        1 |      4 |    **67** | Not now                                        |
|   11 | Glances at the box after a tap on Unload (C6)                       | Game characters         |      2 |      4 |    3 |       3 |      4 |        1 |      5 |    **63** | Not now                                        |
|   12 | A different reaction for each way out (C9)                          | Duolingo                |      2 |      3 |    3 |       4 |      5 |        1 |      3 |    **60** | Not now                                        |
|   13 | Dozes when nobody touches it (C12)                                  | Desktop pets            |      1 |      3 |    3 |       3 |      5 |        1 |      5 |    **56** | Not now                                        |
|   14 | Drag to stretch it (C14)                                            | Fidget apps             |      2 |      2 |    3 |       4 |      2 |        2 |      3 |    **51** | No, then built with a button in R28 (ADR 0016) |

### The whole app

| Rank | Idea                                                           | Idea from                     | Relief | Safety | Ease | Delight | Access | Evidence | Effort | **Score** | Decision |
| ---: | -------------------------------------------------------------- | ----------------------------- | -----: | -----: | ---: | ------: | -----: | -------: | -----: | --------: | -------- |
|    1 | Saved as a real ending: larger pebble, Done for now first (U2) | Calm, Finch                   |      5 |      5 |    4 |       5 |      5 |        2 |      3 |    **90** | Build    |
|    2 | Soothe in two small steps instead of one dense screen (U4)     | How We Feel                   |      5 |      5 |    5 |       3 |      5 |        3 |      3 |    **88** | Build    |
|    3 | A large breathing pebble with a ring, not a countdown (U5)     | Apple Watch, Calm             |      5 |      5 |    4 |       4 |      4 |        4 |      3 |    **87** | Build    |
|    4 | A warmer Welcome (U8)                                          | Bears Gratitude               |      3 |      5 |    5 |       5 |      5 |        2 |      5 |    **87** | Build    |
|    5 | One layout for every step: buttons docked in thumb reach (U1)  | Headspace, Duolingo           |      4 |      5 |    5 |       3 |      4 |        3 |      3 |    **81** | Build    |
|    6 | Answered questions fold away on Sort (U3)                      | Duolingo one-question screens |      4 |      5 |    5 |       3 |      4 |        3 |      3 |    **81** | Build    |
|    7 | Each way out has its own light behind it (U6)                  | Headspace colour worlds       |      3 |      5 |    3 |       5 |      5 |        1 |      5 |    **80** | Build    |
|    8 | Separate shows thoughts, not tools (U7)                        | Things, Bears Gratitude       |      4 |      5 |    5 |       3 |      4 |        2 |      3 |    **80** | Build    |
|    9 | History as a calm list by day (U9)                             | Daylio, Stoic                 |      4 |      4 |    5 |       3 |      4 |        2 |      3 |    **76** | Build    |
|   10 | Your data as short rows that open (U10)                        | iOS Settings                  |      3 |      5 |    5 |       2 |      4 |        2 |      3 |    **72** | Build    |
|   11 | Flip-through starters above the box (U11)                      | Bears Gratitude               |      3 |      3 |    3 |       4 |      4 |        2 |      4 |    **66** | Later    |
|   12 | Hold to release with a filling ring (U13)                      | Not Boring                    |      3 |      4 |    3 |       4 |      3 |        1 |      3 |    **65** | Later    |
|   13 | Soft sounds (U12)                                              | Not Boring, Calm              |      2 |      3 |    3 |       4 |      3 |        1 |      3 |    **56** | Later    |

### Ruled out

| Rank | Idea                                            | Idea from       | Relief | Safety | Ease | Delight | Access | Evidence | Effort | **Score** | Decision |
| ---: | ----------------------------------------------- | --------------- | -----: | -----: | ---: | ------: | -----: | -------: | -----: | --------: | -------- |
|    1 | A pebble that talks back (chat) (X2)            | Wysa            |      2 |      1 |    3 |       4 |      4 |        2 |      1 |    **47** | Never    |
|    2 | Streaks, points or a pebble that needs you (X1) | Finch, Duolingo |      1 |      1 |    3 |       4 |      4 |        1 |      2 |    **43** | Never    |

## What the evidence says, honestly

- No study we found tests stroking or tapping a character on a phone. Touching the pebble is there
  for warmth; Mindspace never claims that it reduces anxiety.
- Paced breathing has moderate support: a huggable breathing device matched a guided meditation
  before a test (n = 129), and a vibrating pacer lowered anxiety a little (d = 0.33). Both were
  physical devices in short studies.
- Virtual pets can turn into chores. So the pebble never needs anything, never reacts to how much
  someone does, and many quick taps make it calmer instead of livelier.

Sources are listed in docs/product/competitive-benchmark.md.

## The companion (R22)

| Touch                                         | What it does                                                                           | Timing                                     |
| --------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------ |
| Tap                                           | Squashes and springs back, eyes smile, glow lifts                                      | 90 ms down, 320 ms back, settled by 900 ms |
| Tap again                                     | The next of four: smile, slow blink, a lean, a small hop. Always the same order        | up to 700 ms                               |
| Eight taps in 4 s (five until ADR 0016)       | Settles: eyes close contentedly, movement drops to a third, for 4 s (was 10 s)         | 400 ms                                     |
| Stroke sideways                               | After 24 px it closes its eyes and leans at most 4° towards the finger; the glow warms | opens 800 ms after the finger lifts        |
| Press and hold (Saved, History's empty state) | Breathes with you while held: grows 4 s, shrinks 6 s, at most 60 s                     | returns in 400 ms                          |
| Someone is writing                            | Looks down at the words                                                                | 200 ms                                     |

Rules:

- A real button around the drawing, at least 44 px. Enter and Space count as a tap. The face stays
  hidden from screen readers; the button has a name, and one short line is announced at most once
  per visit.
- Touching it never takes focus from the text box and never closes the keyboard.
- Every reaction ends within 1.5 s unless it is being held. With reduced motion only the face and
  glow change.
- A sideways stroke never blocks scrolling the page.
- Kind faces only. No speech, needs, points, streaks, counts, unlocks or rare reactions.
- Not on Help now, the safety check, the close after a crisis, or the lock screen. The breathing
  pebble in Soothe guides the breath, so touching it does nothing.
- "Touch the companion" can be switched off in Your data: it is then a still drawing and leaves the
  tab order.

## The interface (R23)

1. **Steps.** Title at the top, content in the space, the finishing buttons docked at the bottom
   (`ActionDock`). One primary button of 56 px; "Skip this step" is a link.
2. **Sort.** After the second answer the questions fold into one 44 px row: "Yes · Now · Change".
   The suggestion's headline is what it gives you ("Do one small step now"), 24 px, with a small
   "Act" label. "Choose another way" is a link.
3. **Soothe.** First "What are you feeling?" as wrapping 44 px chips, with "Not sure". Then two
   equal cards with a small picture each: "Breathe for a minute" and "Notice what's around you".
   Stopping either returns to these two cards.
4. **Breathing.** A 200 px pebble, a thin ring that fills over the minute instead of a countdown,
   and a 28 px cue.
5. **Release.** The water runs behind the docked button, the pebble's eyes follow the leaf, and
   "Watch it drift" becomes "Off it goes."
6. **Light.** Each way out has its own soft light, low and centred: amber for Act, blue for Plan,
   mint for Soothe, lilac for Release. Help now and the safety check have none.
7. **Saved.** A 128 px pebble. Outcome chips in words, arriving 80 ms apart: "1 small step",
   "1 planned", "1 soothed", "1 let go". No total. The primary button is "Done for now", which
   lets the pebble sleep and says "See you later." "Put something else down" is a link.
8. **Separate.** Rows of thought text with one 44 px "Edit" control each, which opens Split, Join
   and Remove. Four thoughts fit on a phone without scrolling.
9. **Welcome.** A 160 px pebble, "Put down what's on your mind." at 30 px, two plain lines:
   "Stays on this device. No account." and "Help now is always at the top."
10. **History.** Grouped under Today, Yesterday and dates, with a 4 px bar in each thought's
    colour. Tapping a thought opens its details (change the way out). Search appears from five
    entries.
11. **Your data.** One 56 px row per setting with its state ("App lock · Off"), opening in place.

Text rules stay the same: contrast of at least 4.5:1, nothing smaller than 15 px, no motion longer
than 5 s without a control, and everything reflows at 320 px and at 200% zoom.
