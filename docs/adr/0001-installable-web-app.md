# 0001: Build an installable web app (PWA), not native

Date: 2026-12-15 · Status: Accepted

## Context

The product must be free to build and free to put in people's hands. Native iPhone distribution
needs a Mac and the Apple Developer Program (US$99/year); Google Play needs a one-time US$25 fee.
Target users in India mostly use Android, many with mid-range phones.

## Decision

Build a progressive web app: one codebase, hosted for free, installable to the home screen on
Android and iPhone.

## Consequences

- ₹0 to ship and update; updates reach everyone instantly.
- No app-store listing at first. The same app can later be wrapped for stores if needed.
- Some device features are weaker on the web (iOS push only for installed apps, which suits our
  notifications-off default).
