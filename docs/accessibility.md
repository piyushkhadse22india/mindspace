# Accessibility

Target: **WCAG 2.2 level AA**, plus extra care for cognitive load because our users arrive overloaded.

## Automated

- `jsx-a11y` strict rules in ESLint.
- axe-core scans the main screens in the dark, night and light colours in the end-to-end tests
  (WCAG 2.0–2.2 A/AA tags), and contrast is measured on the painted pixels in all three.
- The same tests run in Safari's and Firefox's engines on every pull request. Real devices and screen
  readers still need people (below).

## Built in

- Focus moves to each new screen's heading; visible focus ring on everything.
- Touch targets at least 44 px (WCAG 2.5.8 asks for 24 px); finishing buttons are at the bottom, in
  thumb reach.
- The companion is a real button with a name; nothing it does is needed to use the app, and it can be
  switched off (ADR 0014).
- The companion can be stretched by dragging; a Stretch button does the same (ADR 0016).
- The folded page on Saved and the companion's hop are pictures only; the words beside them say what
  matters.
- No drag-only interactions (2.5.7); help is in the same place on every screen (3.2.6).
- Dark by default, with an optional light theme (R27) for people who read dark text on light more easily.
- Help now stays in view while a page scrolls, and never covers what has focus (2.4.11).
- Respects reduced motion; text follows the size set in the browser (type is in rem, tested at 200%).
- Plain language, one main action per screen.

## Manual checks each milestone

- TalkBack on Android Chrome and VoiceOver on iPhone Safari through the whole flow.
- 200% zoom and 320 px width with no sideways scrolling.
- Keyboard only on desktop.
