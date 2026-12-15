# Contributing

## Workflow

1. Branch from `main`: `feat/thought-cards`, `fix/draft-loss`, `docs/threat-model`.
2. Commit with [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`,
   `docs:`, `test:`, `chore:`, `refactor:`, `ci:`.
3. Open a pull request using the template. CI must pass before merging.

## Definition of done

- The PRD requirement's acceptance criteria are met and covered by tests.
- `npm run check` and `npm run test:e2e` pass.
- Accessible: keyboard and screen reader work, axe scan clean, light and dark mode.
- Secure: no new network requests, HTML rendering of user text, or third-party runtime code.
- Private: any new stored data is listed in `docs/privacy/privacy.md`.
- Safe: changes to safety-critical files have a second reviewer and a hazard log entry.
- Decisions with lasting impact have an ADR.

## Code conventions

- Pure logic lives in `src/domain` and has unit tests; UI calls repositories in `src/data`, never
  Dexie directly.
- Database schema changes add a new Dexie version with a migration and a test. Never edit an
  existing version.
- User-facing text: plain, warm, short. No exclamation marks, no guilt, no urgency except on Help now.
- Dependencies are pinned. Add one only when it does real work, and say why in the PR.
