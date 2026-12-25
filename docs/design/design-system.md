> **Superseded in part by [Direction D](direction-d.md)** (2026-12-16): dark by default with an optional light theme, Nunito,
> chunky "ledge" components and the companion. The token names below are unchanged; their values
> and the new tokens are listed in `direction-d.md`, which wins where the two differ.

# Mindspace design system

Source of truth: `src/styles/global.css`. Token names are **stable**. Other features use them, so
rename only with a search across `src/`. New CSS should use tokens, never raw colours or pixel
spacing.

## Principles

1. **Quiet by default.** Neutral, warm surfaces. Colour appears only where it carries meaning:
   Help now (safety) and the four ways out (Act, Plan, Soothe, Release).
2. **One primary action per screen.** It's the filled ink button; everything else is outlined or a
   link.
3. **Low stimulation.** Soft shadows instead of hard borders, no flashing, no badges, no red counts.
   Motion is short and optional.
4. **Tired thumbs.** Targets are at least 44 px (48 px for primary actions and answers).

## Colour

Three themes share one set of semantic tokens: light (default), dark (`prefers-color-scheme`) and
night (`html.night`, 10 pm to 6 am). Every pairing below meets WCAG 2.2 AA. axe checks this in
end-to-end tests for all three themes.

| Token                        | Light             | Dark             | Night             | Use                                   |
| ---------------------------- | ----------------- | ---------------- | ----------------- | ------------------------------------- |
| `--bg`                       | `#f6f4f1`         | `#12131c`        | `#15110e`         | Page                                  |
| `--surface`                  | `#ffffff`         | `#1c1e2c`        | `#211a16`         | Cards, fields, buttons                |
| `--surface-sunken`           | `#efece7`         | `#171824`        | `#1a1411`         | Quoted thought, disabled              |
| `--ink`                      | `#1c1f33`         | `#eceef8`        | `#e9ddcf`         | Text                                  |
| `--muted`                    | `#595c70`         | `#a9adc8`        | `#b9a998`         | Secondary text                        |
| `--line`                     | `#e2ded7`         | `#2f3247`        | `#3b3029`         | Borders, dividers                     |
| `--primary` / `--on-primary` | ink / white       | light / dark     | warm light / dark | The one main button, selected answers |
| `--help` / `--on-help`       | `#b93a1d` / white | `#ff9a7f` / ink  | `#ff9a7f` / ink   | **Help now only**                     |
| `--focus`                    | `#3a63e8`         | `#8fa8ff`        | `#c9b2ff`         | Focus ring                            |
| `--error` / `--on-error`     | `#a1261b` / white | `#ff9b91` / dark | `#ff9b91` / dark  | Errors                                |
| `--danger` / `--on-danger`   | —                 | `#e3a6b8` / dark | `#e3a6b8` / dark  | Destructive confirm (muted rose)      |

Outcome colours (text colour plus a background tint): `--act`/`--act-tint`,
`--plan`/`--plan-tint`, `--soothe`/`--soothe-tint`, `--release`/`--release-tint`. Act is amber,
Plan indigo, Soothe teal, Release violet. None of them is red, so nothing competes with Help now.
Use the text colour only on `--surface`, `--bg` or its own tint.

## Typography

System font stack (no web fonts: faster, private, works offline), including Noto Sans Devanagari
for Hindi.

| Token         | Size           | Use                                                  |
| ------------- | -------------- | ---------------------------------------------------- |
| `--text-2xl`  | 28–40 px fluid | Screen title (h1)                                    |
| `--text-xl`   | 24 px          | Suggestion title                                     |
| `--text-lg`   | 20 px          | Section titles (h2), calm statements, quoted thought |
| `--text-base` | 17 px          | Body (default)                                       |
| `--text-sm`   | 15 px          | Labels, fine print. Nothing smaller.                 |

Line height: `--leading-tight` 1.15 for headings, `--leading-body` 1.55 for text. Weights:
`--weight-regular` 400, `--weight-medium` 500, `--weight-strong` 600, `--weight-heading` 650.

## Spacing

4 px base: `--space-1` 4 · `--space-2` 8 · `--space-3` 12 · `--space-4` 16 · `--space-5` 24 ·
`--space-6` 32 · `--space-7` 48. Page gutter: `--space` (16–28 px fluid). Use `--space-3` between
elements in a screen, `--space-5` between groups.

## Shape and elevation

Radius: `--radius-sm` 10 (fields), `--radius-md` 14 (cards; legacy alias `--radius`), `--radius-lg`
20 (the unload box, suggestion), `--radius-pill` (buttons, answers). Elevation: `--shadow-1` (resting
cards and buttons), `--shadow-2` (the suggestion). Dark and night drop most shadows.

## Motion

`--duration-fast` 120 ms, `--duration-base` 200 ms, `--ease`. Only hover, press and the breathing
circle move. Selecting an answer is instant. `prefers-reduced-motion` turns all motion off,
including the breathing circle (its words still change).

## Components

| Class                                           | What it is                                                                                                           |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `.btn`                                          | Pill button, 48 px. Modifiers: `.primary`, `.small` (44 px), `.link`, `.danger`, `.outcome`, `.help-btn`, `.nav-btn` |
| `.pill` inside `.choice`                        | One-tap answer (native radio, styled)                                                                                |
| `.card`, `.entry`, `.line`, `.notice`           | Raised surfaces                                                                                                      |
| `.thought`                                      | The thought being worked on, on a sunken surface                                                                     |
| `.suggestion.outcome-{act,plan,soothe,release}` | Suggested way out, titled in its outcome colour                                                                      |
| `.text-input`, `.dump`, `.file-input`, `.check` | Fields                                                                                                               |
| `.group`                                        | A titled section with a divider above                                                                                |

## Brand

The mark (`src/features/welcome/BrandMark.tsx`, `public/favicon.svg`, `public/icons/*`) is four
points on an ink tile, one per way out. It uses fixed brand colours, not theme tokens. App icons:
`icon-192.png`, `icon-512.png` (rounded tile, transparent corners), `maskable-512.png` and
`apple-touch-icon.png` (full bleed, content inside the 80% safe zone).
