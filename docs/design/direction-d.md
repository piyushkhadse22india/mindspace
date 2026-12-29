# Direction D: Night companion

Status: foundation built in `feat/d-foundation` · Owner: design · Date: 2026-12-16

## Why this direction

After a pre-testing review, the owner judged the interface "not up to the level" and asked for an
industry benchmark. Three directions were drawn on the design canvas (A Still water, B Quiet paper,
C Soft companion). The owner chose to combine **A's night palette** with **C's companion and
tactile feel**: Direction D. It suits the core moment, late-night overthinking, and the research
for distressed users:

- **Calm, few actions per screen.** One primary action and large targets.
- **Gentle, optional sensory feedback.** Soft motion, and opt-in haptics.
- **No trend-chasing UI.** Nothing flashy or noisy.

Canvas: <https://claude.ai/artifact/N1D7ZCiaqUqUqAndLGo6DP> (row D).

## Principles

1. **Dark, deep and quiet.** The default is a night-blue ground with one soft light source. The
   optional light theme is the same room in the morning (below).
2. **Tactile.** Raised things sit on a solid ledge and sink when pressed, so taps feel physical.
3. **A companion, not a chatbot.** The pebble is decorative and never speaks for itself. Its words
   live in visible speech bubbles, and it never gives advice or reassurance.
4. **Warm amber marks the main moment** (mic, progress). Chosen tiles and ticked boxes use the light ink of the primary button, so amber never collides with Act. Outcome colours carry meaning only.
5. **Help now stays plain.** It's a flat coral pill with no ledge, animation or companion.

## Tokens (in `src/styles/global.css`)

| Token                                   | Value                                   | Use                                                                     |
| --------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------- |
| `--bg`                                  | `#0f2233`                               | Night ground                                                            |
| `--surface`                             | `#18304a`                               | Raised cards, tiles, quiet buttons                                      |
| `--control-on-card`                     | `#274766`                               | Quiet buttons and tiles that sit on a card (`--control` switches to it) |
| `--bubble`                              | `#1c3349`                               | Speech bubble, current nav item                                         |
| `--ledge`                               | `#0a1826`                               | Solid shadow under raised things                                        |
| `--ink` / `--ink-soft` / `--muted`      | `#eef3f7` / `#b7c7d4` / `#a9bccb`       | Text, AA on all surfaces                                                |
| `--primary` (+ `--primary-ledge`)       | `#eef3f7` (`#8fa5b8`)                   | Main action button                                                      |
| `--amber` (+ `--amber-ledge`)           | `#ffd48a` (`#b88f4e`)                   | Mic, progress                                                           |
| `--help` / `--on-help`                  | `#ff8f73` / `#1a1420`                   | Help now only                                                           |
| `--act` `--plan` `--soothe` `--release` | `#ffd48a` `#9cbcff` `#8fe0c9` `#cbbcff` | Outcome fills (dark text) and outcome text on night                     |
| `--*-tint`                              | dark mixes                              | Quiet outcome backgrounds                                               |

The night variant (`html.night`, 10 pm to 6 am) is dimmer and warmer and still meets AA. It
covers every screen except Help now, the safety check and the close after it.

**Morning, the optional light theme (R27, `html.light`).** A pale ground (`#e8eff5`), white cards on a
soft blue-grey ledge, night blue for words and the main button. The companion, Help now's coral and the
outcome fills keep their colours. Fills carry dark text in every theme; words and lines in an outcome
colour use its `-ink` token (`--act-ink`, `--plan-ink`, …), which is deeper in light. New CSS uses `-ink`
for text and the plain token for fills. Never shown in night hours (`src/lib/appearance.ts`).

Other tokens:

- **Type:** Nunito (self-hosted, ADR 0011), weights 500 to 800. Headings 800, body 500.
- **Shape:** radius 14, 20 and 28 px. The ledge is 5 px (3 px on small buttons).
- **Motion:** durations 120, 220 and 450 ms. Easing: standard, out, and a spring for "pop".

## Components (`src/components`)

| Component                          | API                                                                                          | Notes                                                                                                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                           | `variant: 'primary' \| 'accent' \| 'quiet' \| 'link'`, `size: 'md' \| 'small'`, button props | Wraps `.btn`; `className="btn primary"` still works                                                                                                                                     |
| `ChoiceGroup`                      | unchanged API, plus `columns?`                                                               | Native radios drawn as chunky tiles; light ink when chosen; opt-in haptic tap                                                                                                           |
| `Card`                             | `className?`                                                                                 | Raised surface (`.d-card`)                                                                                                                                                              |
| `SpeechBubble`                     | `className?`                                                                                 | The companion's words; real text                                                                                                                                                        |
| `ProgressBar`                      | `value`, `max`, `label`                                                                      | `role="progressbar"` with its label                                                                                                                                                     |
| `GlowBackdrop`                     | `tone?: 'amber' \| 'act' \| 'plan' \| 'soothe' \| 'release'`                                 | Fixed, behind content, decorative. The header renders it, except on Help now. Amber in the corner by default; a step calls `useWayOutLight(outcome)` for its own light, low and centred |
| `Companion`                        | `mood`, `size`, `animated`, `halo`                                                           | Always `aria-hidden`                                                                                                                                                                    |
| `TouchCompanion`                   | `mood`, `size`, `halo`, `hold?`, `listening?`                                                | The companion as a real button that answers taps and strokes (ADR 0014); a still `Companion` when switched off                                                                          |
| `ActionDock`                       | children                                                                                     | The buttons that finish a screen, at the bottom in thumb reach                                                                                                                          |
| `ComfortSettings`                  | none                                                                                         | "Touch the companion" (on) and "Gentle vibration" (off), in Settings                                                                                                                    |
| `SettingRow` (`src/features/data`) | `title`, `state?`, `danger?`                                                                 | One 56 px setting row that shows its state and opens in place                                                                                                                           |

Utility classes: `.rise`, `.pop`, `.fade-in`, `.chip`, `.companion-row`, `.bubble-title`.

## The companion

Moods: `idle` (open eyes, small smile), `happy` (bigger smile), `curious` (a soft open smile, one raised brow),
`calm` (closed curved eyes), `sleepy` (closed eyes, a small "z").

| Where                                                                                                        | Allowed                                                                                                               |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Welcome, Unload, Separate, Sort, Act, Plan, Soothe, Release, Saved, History empty state, its row in Settings | Yes. Moods fit the moment: Sort suggestions use `happy` for Act, `curious` for Plan and `calm` for Soothe and Release |
| Lock screen                                                                                                  | Only `sleepy`, never animated                                                                                         |
| Help now, the safety check, anything about crisis, errors                                                    | **Never**                                                                                                             |

**Touching it (R22).** Everywhere in the first row it is a `TouchCompanion`, except the pebble that
guides the breathing. After the safety question came up, Unload shows a still drawing. Holding it
to breathe is offered on Saved and on History's empty state. The full behaviour is in
[the UI spec](../product/specs/ui-upgrade.md) and [ADR 0014](../adr/0014-touchable-companion.md).

**Playing with it (R28).** It has a screen of its own, `#play`: pat, tickle, stretch, bubbles, and a leaf,
flower, scarf or hat to wear. What it wears shows wherever it is drawn, except on the lock
screen and on the quiet start after the safety question has come up. Offered in
one line, "Play with me for a bit", after it is touched on Unload or Saved. See
[ADR 0016](../adr/0016-play-with-the-companion.md).

**In the journey (R31, R32).** In Release it offers, in a bubble that is a button, "What would you tell a
friend?", and borrows the thought if asked. It says it can only pretend, and quotes the person's words
as theirs. Never once the safety question has come up. On Saved it settles on the folded page
(`FoldedPage`), and hops once when a small step is ticked. See
[ADR 0017](../adr/0017-words-in-a-step.md).

**Its name (R21).** Optional, set in Settings. It appears only as a quiet `.bubble-greeting` line
above the heading on Welcome ("Hi, I'm Pebble.") and Unload ("Hey, it's Pebble." by day, "Pebble's
here." at night), and never where the companion itself is not allowed, nor on the lock screen.

## Motion rules

- **Screen changes:** run through `withViewTransition` (`src/lib/motion.ts`). The View Transitions
  API gives a 160 ms fade-out and a 260 ms rise-in. With reduced motion or no API support, screens
  swap instantly.
- **Entrances:** `.rise` (movement only, never fading text) for content and `.pop` (spring) for
  a suggestion card.
- **The companion:** bobs and blinks slowly. The mic shows a soft ring only while listening.
- **Reduced motion:** a global rule stops every animation and transition, and an e2e test checks
  that nothing runs.
- **Never animate Help now.**

## Haptics

`src/lib/haptics.ts`: `tap()` vibrates for 8 ms, only when "Gentle vibration" is on. It's off by
default and turned on under Touch and vibration in Settings. Tiles call it when an answer is chosen, the
companion when it is tapped, and each in-breath while it is held (14 ms).

## Screen map for the next engineers

| Screen                                   | Build in D                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                                   | Done: lowercase wordmark, History pill, Help now coral pill                                                                                                                                                                                                                                                                            |
| Welcome, Unload                          | Done. Welcome: a 160 px companion, one headline, two plain lines                                                                                                                                                                                                                                                                       |
| Saved                                    | A 128 px companion to breathe with, outcome chips in words, "Done for now" first                                                                                                                                                                                                                                                       |
| Separate                                 | One row per thought with "Edit", which opens Split, Join and Remove; companion `curious` with "Here's what you put down" in a bubble                                                                                                                                                                                                   |
| Sort                                     | `ProgressBar` ("Thought n of m"), the thought in a raised card, `ChoiceGroup` tiles that fold into one row ("Yes · Now · Change") once both are answered, then the suggestion card filled with the outcome colour: the way out as a label, what it gives you as the headline, the companion on a night ground. Buttons in `ActionDock` |
| Act / Plan                               | `StepLayout`: title, raised card for the thought, the field or quick-pick tiles, `ActionDock`, and the way out's own light behind                                                                                                                                                                                                      |
| Soothe                                   | Two screens: feeling chips, then two equal cards with a small picture (Breathe for a minute, Notice what's around you). Breathing: a 200 px companion inside a ring that fills over the minute. Grounding: a large mint number, tap-to-count dots, companion `calm`                                                                    |
| Release                                  | The leaf on a night stream that runs on behind the docked button; the companion on a rock watches the leaf, then closes its eyes (`calm`) as "Off it goes." appears                                                                                                                                                                    |
| History                                  | Entries as raised cards; outcome shown as a small coloured chip; empty state with companion `idle`                                                                                                                                                                                                                                     |
| Settings                                 | Sections as raised cards; inputs inset; danger button muted rose (`--danger`) with ledge, never Help-now coral                                                                                                                                                                                                                         |
| Help now, safety plan form, safety check | Plain, no companion and no glow; keep current layout and wording (safety-critical)                                                                                                                                                                                                                                                     |
| Lock screen                              | Companion `sleepy` (static); passcode field inset; Help now reachable                                                                                                                                                                                                                                                                  |
