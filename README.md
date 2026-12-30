# Mindspace

A calm place to put down what's on your mind. Built for overthinkers.

Mindspace turns a brain dump into separate thoughts and helps each one find a way out: **Act**,
**Plan**, **Soothe** or **Release**. Then it lets you go. Sessions are meant to take 2–4 minutes.

**Live app:** https://piyushkhadse22india.github.io/mindspace/

## Principles

- **Private by default.** Everything stays on your device. No accounts, analytics, trackers or ads.
- **A short exit, not a destination.** No streaks, feeds or notifications pulling you back.
- **Help is one tap away.** The Help now screen connects to Tele-MANAS (14416) and emergency (112).
- **Honest.** Mindspace helps organise thoughts. It is not therapy and does not treat any condition.

## Status

Ready for the first usability test (M6), once a clinician has read its safety parts. Every planned
requirement (R1–R32) is built, in the Direction D night-companion design. Every requirement has had a review by separate
reviewer agents, not yet by a clinician. See the
[release readiness report](docs/quality/release-readiness.md), the
[roadmap](docs/product/roadmap.md) and the [release checklist](docs/product/release-checklist.md).
Public launch waits on the owner actions listed in the readiness report.

## Something not working?

[Tell us here](https://github.com/piyushkhadse22india/mindspace/issues/new?template=problem.yml).
Reports are public, so leave out anything private, above all what you wrote in Mindspace. For a
security problem, see [SECURITY.md](SECURITY.md).

## Run it locally

Needs Node 22.12 or newer.

```bash
npm ci
```

```bash
npm run dev
```

Then open http://localhost:5173/mindspace/.

| Command                 | What it does                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`         | Format check, lint, typecheck, unit tests, production build                                                                                 |
| `npm run test:coverage` | Unit and component tests with coverage thresholds                                                                                           |
| `npm run test:e2e`      | Browser tests on the production build: flows, accessibility, CSP, no external requests. CI also runs them in Safari's and Firefox's engines |

## How it's built

React and strict TypeScript on Vite; data in IndexedDB via Dexie; tests with Vitest, Testing
Library and Playwright with axe. Deployed to GitHub Pages by GitHub Actions after every check passes.

```
src/
  app/           App shell and screen flow
  components/    Shared UI (header with Help now)
  data/          IndexedDB schema and repositories
  domain/        Pure rules: validation, normalisation
  features/      unload, close, help
  lib/           Speech recognition wrapper, focus helper
e2e/             Playwright tests
docs/            Product, decisions, security, privacy, safety, accessibility
```

## Documentation

- [Product requirements](docs/product/PRD.md), [roadmap](docs/product/roadmap.md) and
  [milestone specs](docs/product/specs/)
- [Release checklist](docs/product/release-checklist.md)
- [Usability-test kit](docs/research/README.md) (M6)
- [Launch copy](docs/marketing/launch-post.md)
- [Architecture decisions](docs/adr/README.md)
- [Threat model](docs/security/threat-model.md) and [security policy](SECURITY.md)
- [Privacy](docs/privacy/privacy.md)
- [Clinical safety and hazard log](docs/safety/clinical-safety.md)
- [Accessibility](docs/accessibility.md)
- [Contributing](CONTRIBUTING.md)

## If you need help now

In India, call Tele-MANAS on **14416** (free, 24/7) or **112** in an emergency.
