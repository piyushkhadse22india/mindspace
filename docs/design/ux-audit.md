# UX audit, pre-testing (December 2026)

Method: walked every screen with Playwright on a Pixel 7 viewport (light, dark, night), desktop at
1280 px, and phones at 320 and 360 px. Evaluated against Nielsen's 10 heuristics, WCAG 2.2 AA, and
cognitive-load principles for anxious, tired users. Before and after screenshots are in the
designer's report to the PM.

Severity: **3** major (hurts the core loop or trust), **2** moderate, **1** minor.

## Fixed in this pass

| #   | Sev | Finding                                                                                        | Heuristic / principle                               | Change                                                                                                                   |
| --- | --- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | 3   | No first-run orientation: the app opens on a blank box with no word on privacy or safety       | Help and documentation; trust                       | One-time welcome: three points (what it's for, private by default, Help now) and **Start**. Help now stays in the header |
| 2   | 2   | Separate screen shows nine equal-weight outlined buttons for three cards; the cards lose focus | Aesthetic and minimalist design; one primary action | Card tools are quiet text buttons (still 44 px) until hovered                                                            |
| 3   | 2   | "Here's what I heard" when the person typed; the app speaks as "I" here and nowhere else       | Match with the real world; consistency              | "Here's what you put down", with a shorter hint                                                                          |
| 4   | 2   | Suggestion box had a heavy 2 px ink border and the outcome had no identity                     | Recognition over recall                             | Raised card, title in the outcome's colour; the same colour in the "choose another way" list                             |
| 5   | 2   | Selected answers faded in over 120 ms, which read as lag                                       | Visibility of status                                | Selection is instant                                                                                                     |
| 6   | 2   | Disabled primary looked like a broken grey button                                              | Visibility of status                                | Disabled = sunken surface with muted text, clearly unavailable                                                           |
| 7   | 2   | Header had no identity; the brand was plain text                                               | Aesthetic; recognition                              | Four-point mark (one per way out); at under 375 px only the mark shows, keeping Help now uncramped                       |
| 8   | 2   | Unstyled native file picker on Your data                                                       | Consistency                                         | Styled to match buttons                                                                                                  |
| 9   | 1   | The closing screen was text alone on an empty page, so the ending felt abrupt                  | Closure; emotional design                           | A soft check mark above "Saved."                                                                                         |
| 10  | 1   | Ad-hoc spacing (8, 10, 12, 14, 16, 18 px mixed) and a cool grey-lilac page                     | Consistency                                         | 4 px spacing scale, one type scale, warm paper background (see the design system)                                        |
| 11  | 1   | Coming up plans blended into the list                                                          | Recognition                                         | Plan-tinted rows with the time in the Plan colour                                                                        |
| 12  | 1   | The primary button could wrap to two lines ("Plan / it") beside a long secondary               | Readability                                         | Buttons don't wrap; rows wrap instead (checked at 320 px)                                                                |
| 13  | 1   | The breathing circle was a flat blue disc                                                      | Calm                                                | A soft teal gradient (Soothe colour)                                                                                     |

Accessibility check after the changes: axe (WCAG 2.0–2.2 A/AA) is clean on every screen in light,
dark and night, and there's no horizontal scrolling at 320 px.

## Recommended, left for the post-testing UI/UX pass

These need evidence from the M6 sessions before changing:

1. **Unload empty state.** The large empty box can feel like a blank page. Try a rotating gentle
   prompt ("What's taking up the most space right now?") and measure time-to-first-word.
2. **Separate screen length.** With 6+ cards the page gets long. Consider collapsing cards to their
   text with an Edit toggle.
3. **History density.** Each thought shows a "Way out" dropdown. If testers don't change outcomes,
   move it behind an Edit control.
4. **Progress feel in Sort.** "Thought 2 of 4" is text only. Test whether a quiet dot indicator
   lowers anxiety or adds pressure.
5. **Voice affordance.** "Speak" is a text button. Testers who unload at night may expect a
   microphone icon.
6. **Night mode entry.** The switch to night is silent. Consider a one-line note the first night.
7. **Desktop layout.** At 1280 px the column is 720 px with wide empty margins. Fine for focus, but
   a two-column History could help returning users.

## Safety-critical copy: suggestions only (not changed)

These files are reserved for clinical review (`src/features/help/**`, `src/features/safety/**`,
`src/domain/safety.ts`):

- Help now: add "Free, confidential" next to Tele-MANAS, and the languages offered, to lower the
  barrier to calling.
- Safety check: "Can I check something?" is warm, but uses "I" (see finding 3). Clinicians should
  decide the voice.
- Help now: consider a short "If you're not in danger right now" line pointing to the safety plan
  once M5 adds it.
