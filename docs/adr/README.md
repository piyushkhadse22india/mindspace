# Architecture decision records

Each significant decision gets a short record: context, decision, consequences. Records are never
edited after acceptance; a new record supersedes or amends an old one, and the old one's status line
points to it.

| #                                           | Decision                                                   | Status   |
| ------------------------------------------- | ---------------------------------------------------------- | -------- |
| [0001](0001-installable-web-app.md)         | Build an installable web app (PWA), not native             | Accepted |
| [0002](0002-react-typescript-vite.md)       | React, strict TypeScript and Vite                          | Accepted |
| [0003](0003-local-first-storage.md)         | Local-first: IndexedDB via Dexie, no backend or accounts   | Accepted |
| [0004](0004-no-third-party-runtime.md)      | No third-party code or requests at runtime; strict CSP     | Accepted |
| [0005](0005-hosting-github-pages.md)        | Host on GitHub Pages for now                               | Accepted |
| [0006](0006-browser-speech-with-consent.md) | Browser speech recognition behind informed consent         | Accepted |
| [0007](0007-deterministic-routing.md)       | Deterministic, explainable routing before any AI           | Accepted |
| [0008](0008-encrypted-backup.md)            | Encrypted backup files with Web Crypto (PBKDF2 + AES-GCM)  | Accepted |
| [0009](0009-app-lock-encryption-at-rest.md) | App lock with encryption at rest                           | Accepted |
| [0010](0010-offline-service-worker.md)      | A small generated service worker for install and offline   | Accepted |
| [0011](0011-self-hosted-font.md)            | Self-hosted Nunito for Direction D                         | Accepted |
| [0012](0012-release-review-hardening.md)    | Security hardening from the release review                 | Accepted |
| [0013](0013-quick-capture.md)               | Quick capture: manifest shortcut and posted share target   | Accepted |
| [0014](0014-touchable-companion.md)         | A companion you can touch, built as a real button          | Accepted |
| [0015](0015-own-origin.md)                  | Ready for an origin of its own, with real security headers | Accepted |
| [0016](0016-play-with-the-companion.md)     | A place to play with the companion                         | Accepted |
| [0017](0017-words-in-a-step.md)             | One field for the words of any step                        | Accepted |
| [0018](0018-when-something-breaks.md)       | What is left when something breaks                         | Accepted |
