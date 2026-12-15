# Accessibility

Target: **WCAG 2.2 level AA**, plus extra care for cognitive load because our users arrive overloaded.

## Automated

- `jsx-a11y` strict rules in ESLint.
- axe-core scans every screen in light and dark mode in the end-to-end tests (WCAG 2.0–2.2 A/AA tags).

## Built in

- Focus moves to each new screen's heading; visible focus ring on everything.
- Touch targets at least 44 px (WCAG 2.5.8 asks for 24 px).
- No drag-only interactions (2.5.7); help is in the same place on every screen (3.2.6).
- Respects reduced-motion and dark mode; text scales with browser settings.
- Plain language, one main action per screen.

## Manual checks each milestone

- TalkBack on Android Chrome and VoiceOver on iPhone Safari through the whole flow.
- 200% zoom and 320 px width with no sideways scrolling.
- Keyboard only on desktop.
