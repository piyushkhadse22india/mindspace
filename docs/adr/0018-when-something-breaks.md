# 0018: What is left when something breaks

Date: 2026-12-30 · Status: Accepted

## Context

An audit tried to break Mindspace: browsers without a feature, storage that is refused, full, cleared or
silent, files that don't arrive, damaged records, page translation, and more than a thousand random taps. Four
things took Help now away with them: one damaged record emptied every screen, storage that failed or never
answered left an empty page, a start script that didn't load left nothing at all, and a reload on the safety
question went past it.

## Decision

- **A break stays where it is.** `CrashGuard` around the current screen shows a way on and the helplines in its
  place; the header, with Help now, is outside it. Help now has its own fallback, the numbers alone
  (`HelpLines.tsx`, which needs nothing but itself). A second guard sits around the whole app. Nothing about
  the error is reported anywhere: it could hold somebody's words.
- **Storage that fails is said,** at once or after eight seconds without an answer, and taken back if it does
  answer.
- **`index.html` carries the numbers itself.** They are under the app from the start, hidden for four seconds,
  so a working start never shows them. This is the one place that repeats them, because it must work without
  any script; a test compares them with `crisisResources.ts`. A download that hangs is worse than one that
  fails: the browser goes on waiting for it. So nothing here waits for another file. The stylesheet comes after
  the message, and the message's look and the choice of light or dark are written into the page
  (`src/pwa/boot.ts`). The policy allows these two pieces by their hash, and nothing else written into the page.
  Safari's engine needs two things more: something like a picture on the page, or it draws nothing at all while
  a file hangs, and an app that waits for its styles itself (`whenStyled.ts`), or it starts without them.
- **A damaged field is read as empty** (`sound.ts`), by the same checks a backup is restored with (`fields.ts`).
  What is stored stays as it is until the entry is saved again. An entry without a readable date comes last in
  History; one whose own words are lost takes them from its thoughts in a backup. A record that a restore would
  still refuse is left out of the backup, or that one record would make the whole file useless, and the person
  is told how many entries aren't complete.
- **The safety question outlives a reload** (`openQuestion.ts`). Until now that it came up was never stored, for
  privacy, and a phone that reloads a page in the background dropped it (REV4-8). It is now in the tab's session
  storage: which entry, never any words or an answer, and gone when the tab or the app is closed. We think a
  question about suicide that can be lost weighs more than a note that it was asked. The app lock doesn't
  cover it. While it is open, "Put something down" and other entries in History come after it. Only an answer, or
  erasing everything, ends it. A clinician is still to confirm this.
- **Words in the box of Act or Plan are kept as they are typed,** with the thought, but don't count as an answer.
  So the shared safety rule can see them, and skipping, leaving or coming back asks when it should. Skipping
  clears ordinary words: it means leaving them unsaid.
- **The browser is told that text is never HTML.** Trusted Types are part of the policy in the page. The one policy
  that exists passes the address of the offline worker, and nothing else.
- **The browser tests also run in Safari's and Firefox's engines** on every pull request. The first runs found
  that Safari's could offer "a new version" on a first visit, on top of "Start", and that its next line trimming
  may leave a long thought with no way to open it.
- **An update waits** until nobody is meeting the app or sorting, and its message lies in the page's own flow, so
  whatever it covers can be scrolled out from under it.

## Consequences

- A new screen gets all this without doing anything. A new field of a thought must be added to `fields.ts` (the
  type demands it) and, if it can safely be empty, to the list in `sound.ts`.
- A library that writes HTML, or loads a script by its address, won't work without a policy of its own. We
  don't want one that does.
- On a first visit without a connection there is no page, so nothing can be shown.
