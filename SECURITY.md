# Security policy

Mindspace holds people's most private thoughts, so we take reports seriously.

## Reporting a vulnerability

Please report privately through GitHub: **Security → Report a vulnerability** on this repository.
Don't open a public issue. We aim to acknowledge within 3 days and to fix high-severity issues
within 14 days.

## Scope

The app code in this repository and the site at https://piyushkhadse22india.github.io/mindspace/.
Issues in browsers, browser extensions or the user's device are out of scope, but tell us if they
affect Mindspace users in a way we could mitigate.

## How we protect users

See the [threat model](docs/security/threat-model.md): local-only storage, an optional app lock
that encrypts private text at rest, passphrase-encrypted backups, no third-party code at runtime, a
strict Content Security Policy, pinned dependencies, CodeQL and Dependabot. Known gaps, accepted
risks and owner actions are listed there too. The most important one: the site currently shares
its origin with any other GitHub Pages site on the same account (G-05), so please report issues in
those sites that could reach Mindspace's storage.
