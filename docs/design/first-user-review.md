# Review: the first minutes, as a first-time user

Date: 2026-12-29. Method: a walk through the built app on a 390 × 760 phone, from Welcome to Saved and
back again, judged with Nielsen's ten heuristics and a cognitive load check (words and choices per
screen). One reviewer, no real users: the usability test (M6) can overturn any of this.

## Verdict

The core is simple. Each screen has one main button, no screen asks more than two things, and the first
three screens hold 20 to 46 words. What confused was around it: what comes next, how to stop, and where
things are.

## Working well

- One primary action per screen, always in the same place, within thumb reach.
- Help now is on every screen and never competes with anything else in coral.
- The questions are short, in everyday words, and answered in one tap.

## Found and fixed

| #   | Severity | Where    | What confused                                                                                       | Heuristic                     | Fix                                                                        |
| --- | -------- | -------- | --------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------- |
| 1   | P1       | Sort     | No visible way to stop. Someone tired after the first of three thoughts had only the browser's Back | 3, control and freedom        | "Finish later" on every card; Unload offers it again                       |
| 2   | P1       | Settings | Light theme, worry time and the companion sat under a page called "Your data"                       | 4, consistency; 2, real world | It is called "Settings"                                                    |
| 3   | P2       | Separate | "Looks right" and "Just save it" didn't say what each leads to                                      | 1, system status              | "Next: two quick questions about each one." and "Save without sorting"     |
| 4   | P2       | Welcome  | Nothing showed that the companion can be touched                                                    | 6, recognition                | "Go on, give me a poke." once, on Welcome; the offer to play after a touch |
| 5   | P2       | Anywhere | Five quick taps made the companion go still for 10 s, which looked broken                           | 1, system status              | Eight taps, 4 s; a play screen where it never goes still                   |
| 6   | P3       | Sort     | A mostly empty card pushed the questions down the screen                                            | 8, minimalist design          | The card is as big as its words                                            |

## How the ideas for playing were scored

Same questions and weights as [the interface upgrade](../product/specs/ui-upgrade.md): out of 100, built
from 70, ruled out by a safety or access score of 2 or less.

| Idea                                         | Relief | Safety | Ease | Delight | Access | Effort | Evidence | **Score** | Decision |
| -------------------------------------------- | -----: | -----: | ---: | ------: | -----: | -----: | -------: | --------: | -------- |
| Dress it up, everything there from the start |      3 |      5 |    5 |       5 |      5 |      4 |        1 |    **84** | Build    |
| Pat, tickle and boop: it depends on where    |      3 |      4 |    5 |       5 |      5 |      4 |        1 |    **80** | Build    |
| Bubbles to pop                               |      3 |      4 |    5 |       5 |      4 |      4 |        1 |    **78** | Build    |
| Its eyes follow your finger                  |      2 |      5 |    5 |       4 |      4 |      5 |        1 |    **76** | Build    |
| Stretch it, and it springs back              |      3 |      4 |    4 |       5 |      4 |      3 |        2 |    **74** | Build    |
| Feed it or look after it                     |      1 |      1 |    3 |       4 |      4 |      2 |        1 |    **43** | Never    |
| Unlock outfits by using the app              |      1 |      1 |    3 |       4 |      4 |      3 |        1 |    **45** | Never    |

"Drag to stretch it" scored 51 in the interface upgrade. Two things raised it: a Stretch button gives
everyone the same thing without dragging, and a screen of its own keeps it away from the writing box.
