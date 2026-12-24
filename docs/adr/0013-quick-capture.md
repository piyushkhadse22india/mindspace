# 0013: Quick capture through a manifest shortcut and a GET share target

Date: 2026-12-17 · Status: Accepted · Amends 0010

## Context

Roadmap F4 (PM decision 2026-12-16): capture should be one tap from the home screen, and text
shared from another app should land in Mindspace. ADR 0010 generates the manifest; it has no
`shortcuts` or `share_target`. Shared text is a new input source from outside the app, so it must
be treated as untrusted, must never become an entry without the person's choice, and must not
leak past the app lock.

## Decision

- **Manifest** (`webManifest` in `src/pwa/buildPlugin.ts`):
  - one shortcut, "Put something down", to `<base>?capture=1`;
  - a `share_target` with `action: <base>`, `method: 'GET'` and params `title`, `text`, `url`.
    GET, text only: no POST, no files, so the worker needs no new route and nothing binary comes in.
- **Reading it** (`src/app/launchCapture.ts`, called from `main.tsx` before the first render):
  `parseLaunchCapture` (`src/domain/capture.ts`) joins the non-empty parts one per line, drops a
  part already contained in another (Android repeats the link inside the text), normalises it like
  any typed text (`normaliseDumpText`) and caps it at the dump length. The capture parameters are
  then removed from the address with `history.replaceState` (other parameters and the hash stay),
  so shared words don't linger in the address bar, the history entry or a reload.
- **Holding it.** The result lives only in a module variable. Nothing is written by this step.
- **Using it.** The Unload screen takes it once, after the draft has loaded: shared text goes below
  the draft, the cursor goes after it, and a polite status says "What you shared is in the box.
  Read it over, then put it down when you're ready." It then behaves like typed words: kept in the draft
  (sealed when the lock is on) and saved as an entry **only** when the person presses Put it down.
  The shortcut alone just puts the cursor in the box.
- **Locked.** The Unload screen isn't shown while the app is locked (nor behind the first-run
  welcome), so the text waits in memory and is added after unlock, then sealed like any draft. It
  is never stored unsealed and never shown on the lock screen. Help now stays one tap away.

## Consequences

- No dependency and no CSP change. The share is a same-origin navigation that the worker answers
  from the cached shell, so sharing works offline. If the browser has evicted part of the cache, the
  worker asks the host for the page **without the query** (amended 2026-12-24), so shared words are
  not sent. Remaining gap: with no worker at all (site data cleared but the app still installed),
  the browser itself requests the full address and the host sees the shared text.
- When the shared text doesn't fit below the draft, the status says so instead of cutting it quietly.
- Rendered only as textarea text by React: markup in shared text stays text (tested).
- If the page is closed while locked, the shared text is gone; the person can share again. We
  accept that rather than store it unsealed.
- Android Chrome and desktop Chromium support both once installed; iOS Safari supports neither
  today, and the app behaves as before there.
