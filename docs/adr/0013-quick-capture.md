# 0013: Quick capture through a manifest shortcut and a posted share target

Date: 2026-12-17 · Status: Accepted, amended 2026-12-25 · Amends 0010

## Context

Roadmap F4 (PM decision 2026-12-16): capture should be one tap from the home screen, and text
shared from another app should land in Mindspace. Shared text is a new input source from outside
the app, so it must be treated as untrusted, must never become an entry without the person's
choice, must not leak past the app lock and must not leave the device.

The first version used a GET share target: the words travelled in the address. The independent
review (SEC2-1, SEC2-2, SEC2-7) showed three problems with that. Chromium starts the page request
itself while a stopped worker is starting, so **every share into a closed app reached the host**.
The browser also kept the address, words included, in its history files. And any link could put
text in the box.

## Decision

- **Manifest** (`webManifest` in `src/pwa/buildPlugin.ts`): one shortcut, "Put something down", to
  `<base>?capture=1`; and a `share_target` that **posts** `title`, `text` and `url` to
  `<base>share`. Text only, no files.
- **The worker answers the post itself.** It reads the form, keeps the words in its memory, and
  redirects (303) to `<base>?capture=shared`. It never stores them, caches them or sends them on.
- **The page takes them once** (`src/app/launchCapture.ts`, called before the first render): it
  asks the worker over a message channel, and the worker forgets them as it answers. The flag is
  removed from the address. Words in a link are never read.
- **Cleaning** (`joinShared` in `src/domain/capture.ts`): non-empty parts one per line, without a
  part already contained in another; normalised like typed text; invisible characters and
  direction marks removed (joiners stay, because scripts and emoji need them); capped at the dump
  length, and flagged if anything was cut.
- **Using it.** Unload adds the words below the draft, unless they are already there, puts the
  cursor after them, and says "Shared text is in the box. Add to it if you like, then put it
  down." with a "Take it out" button. They are saved as an entry **only** when the person presses
  Put it down. The shortcut alone just puts the cursor in the box.
- **Locked.** Unload isn't shown while the app is locked (nor behind the first-run welcome), so the
  words wait in memory and are added after unlock, then sealed like any draft. The
  forgot-passcode erase forgets them.

## Consequences

- No dependency and no CSP change (`form-action 'none'` limits forms _on_ our page, not a share
  from outside). Sharing works offline.
- If the browser stops the worker in the moment between the redirect and the page asking, the
  words are lost. The page then says "What you shared didn't arrive. Please share it again." We
  accept that rather than store them.
- With no worker at all (site data cleared but the app still installed), the browser posts the
  words to the host, which refuses the request. They are then not in an address or a usual access
  log, but they did leave the device. Only our own server or a native app could close this gap.
- Another site can post a form to the share target. The words are shown as text, unsaved, with a
  neutral note and a way to take them out.
- An app installed before this change keeps the old share target until Android refreshes it, usually
  within a few days of opening the app. Until then a share opens Mindspace without the words.
- Android Chrome and desktop Chromium support both once installed; iOS Safari supports neither
  today, and the app behaves as before there. Checked in Chromium only; a real Android phone is on
  the release checklist.
