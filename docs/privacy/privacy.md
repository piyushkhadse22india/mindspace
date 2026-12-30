# Privacy

## Data inventory

| Data                                                                                                                                                      | Purpose                                                            | Stored                                                                                                                                                                                         | Leaves the device?                                                                                                      | Kept                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Dump text                                                                                                                                                 | The core feature                                                   | IndexedDB                                                                                                                                                                                      | No                                                                                                                      | Until the person deletes it (History, or Settings → Delete everything)          |
| Draft text                                                                                                                                                | Not losing words                                                   | IndexedDB                                                                                                                                                                                      | No                                                                                                                      | Until saved or cleared                                                          |
| Last words of a draft, as the page closes (only with the app lock off)                                                                                    | Not losing words on a sudden close                                 | localStorage, moved into IndexedDB on the next open                                                                                                                                            | No                                                                                                                      | Until the next open                                                             |
| Thought cards being edited on Separate                                                                                                                    | Not losing edits when leaving                                      | IndexedDB drafts (sealed by the app lock)                                                                                                                                                      | No                                                                                                                      | Until "Looks right", or the entry is sorted or deleted                          |
| A correction being written in History                                                                                                                     | Not losing it on the way to Help now or when the lock closes (R24) | IndexedDB drafts (sealed by the app lock), until saved, cancelled or deleted                                                                                                                   | No                                                                                                                      |
| Thought cards and sorting answers (influence, timing or feeling strength, chosen way out)                                                                 | Separating and sorting (M2)                                        | IndexedDB                                                                                                                                                                                      | No                                                                                                                      | With their dump                                                                 |
| Responses: small step, a plan's first step, what you would tell a friend, planned time, feeling word, whether breathing was done                          | Act, Plan, Soothe, Release (M3)                                    | IndexedDB, as they are typed                                                                                                                                                                   | No. A calendar file is created only when asked, and holds a generic title and the time, never the thought               | With their dump                                                                 |
| Whether 5-4-3-2-1 grounding was finished (never what was noticed)                                                                                         | Soothe grounding (F3, R19)                                         | IndexedDB, on the thought                                                                                                                                                                      | No                                                                                                                      | With their dump                                                                 |
| Voice audio                                                                                                                                               | Speech to text                                                     | Not stored                                                                                                                                                                                     | Yes, to the browser's speech service (Google/Apple), only after consent                                                 | Per that vendor's policy                                                        |
| Voice consent (version, time)                                                                                                                             | Record of informed consent                                         | IndexedDB                                                                                                                                                                                      | No                                                                                                                      | Until site data is cleared                                                      |
| "Lighter than before?" answer (yes or no)                                                                                                                 | Knowing whether a session helped (R16)                             | IndexedDB, on the unload                                                                                                                                                                       | No                                                                                                                      | With the unload                                                                 |
| Plan check-in: It's done or Let it rest, and when; on how many days the card was shown unanswered, and when last (fixed labels, a small number and times) | Bringing a plan back without nagging (R17)                         | IndexedDB, on the thought; not encrypted by the app lock                                                                                                                                       | No                                                                                                                      | With the thought                                                                |
| "This came back" match (R18)                                                                                                                              | Reminding someone what helped last time                            | Not stored: worked out in memory on the closing screen, from texts opened after unlocking. No earlier words are shown                                                                          | No                                                                                                                      | Not kept                                                                        |
| Text shared into Mindspace from another app                                                                                                               | Quick capture (R20, ADR 0013)                                      | Memory (the offline worker, then the page) until Unload shows, which is after unlock; then the Unload draft (sealed by the lock). Never in an address or the browser's history                 | No, except when site data was cleared while the app stayed installed: that one share goes to the host, which refuses it | As draft text; lost if the app closes while locked                              |
| Companion name (optional)                                                                                                                                 | The companion's greeting (R21)                                     | IndexedDB settings; not encrypted by the lock, never shown on the lock screen                                                                                                                  | No                                                                                                                      | Until cleared in Settings, or everything is erased                              |
| What the companion wears (none, leaf, flower, scarf or hat)                                                                                               | Dressing it up (R28)                                               | IndexedDB settings; not shown on the lock screen. That someone played is never recorded                                                                                                        |
| Night mode setting                                                                                                                                        | Dimming late at night                                              | IndexedDB                                                                                                                                                                                      | No                                                                                                                      | Until changed or deleted                                                        |
| Worry time (a time of day, optional)                                                                                                                      | Offering it in Plan and going through what waits (R26)             | IndexedDB settings, and a mark on each plan left for it (not encrypted by the app lock). A daily reminder is a calendar file made only when asked for; it doesn't mention worry or any thought | No                                                                                                                      |
| Appearance (light or match device; nothing for dark)                                                                                                      | The light theme (R27)                                              | localStorage, because it must be known before the page is drawn; Delete everything clears it                                                                                                   | No                                                                                                                      |
| The look-back (R25)                                                                                                                                       | Seeing the last seven days                                         | Not stored: worked out in memory each time it is opened                                                                                                                                        | No                                                                                                                      |
| "Welcomed" flag (the first-run welcome was seen)                                                                                                          | Not showing the welcome again                                      | IndexedDB settings                                                                                                                                                                             | No                                                                                                                      | Until everything is deleted                                                     |
| Touch and vibration settings: gentle vibration, touching the companion (on or off). Touches themselves are never recorded                                 | How the app feels                                                  | IndexedDB settings                                                                                                                                                                             | No                                                                                                                      | Until changed or deleted                                                        |
| Wrong-passcode count and time of the last miss                                                                                                            | The growing pause between tries                                    | IndexedDB settings                                                                                                                                                                             | No                                                                                                                      | Until the right passcode is entered, or everything is erased                    |
| Safety plan: a trusted person's name and phone number, up to three things that help                                                                       | Shown on Help now in a crisis (R13)                                | IndexedDB settings; not encrypted by the app lock, so it can be read without unlocking                                                                                                         | No                                                                                                                      | Until edited, removed, or Delete everything (kept by the forgot-passcode erase) |
| App lock record: salt and wrapped data key, never the passcode                                                                                            | Unlocking the encrypted data (ADR 0009)                            | IndexedDB                                                                                                                                                                                      | No                                                                                                                      | Until the lock is turned off or everything is erased                            |
| Backup file                                                                                                                                               | Keeping data safe, moving devices                                  | Wherever the person saves it                                                                                                                                                                   | Only if the person moves it; always encrypted with their passphrase (ADR 0008)                                          | Up to the person                                                                |

Correcting or deleting one thought (R24) changes the stored entry itself; no earlier wording is kept. A
backup made before the change still holds the old words, and restoring it can bring them back.

The answer to the safety question is never stored. That it came up is remembered in this tab's session
storage until the tab or the app is closed: while it waits for an answer, which entry it is about, so a
reload can't skip it; after that, only that it came up, to keep the start screen quiet. It never holds any
words. The app lock doesn't encrypt it, and a browser that reopens or copies a
tab brings it along. Delete everything clears it, in other open tabs too.

"Report it on GitHub" in Settings opens a page on github.com, and only when it is tapped. Mindspace adds
nothing to it. What is written there is public and falls under GitHub's own privacy terms.

Mindspace has no server, accounts, analytics, cookies or advertising.

### What the app lock encrypts, and what stays readable

With the app lock on, these are encrypted on the device: unload text, draft text, thought text and
small steps. Everything else stays readable to anyone who copies this browser's files, without the
passcode (ADR 0012, SEC-5):

- when each unload, thought and response was made, and planned times;
- sorting answers (influence, timing, intensity), the chosen way out, whether the step was done,
  whether breathing or grounding was done, the "lighter" answer, the plan check-in (done or let it rest, and
  when), and how an unload was entered (typed or voice);
- the **feeling word** chosen in Soothe (a fixed label such as "anxious" or "ashamed");
- every setting, including the safety plan.

Turning the lock on rewrites existing text in encrypted form, but the browser can keep older copies
of earlier plain text, and of deleted entries, in its files for a while until it compacts them
(SEC-9). If privacy from someone who might copy the browser's files matters, turn the lock on
before writing.

### Erasing

- **Settings → Delete everything** deletes every unload, thought, draft and setting, **including
  the safety plan**.
- Other open Mindspace tabs drop what is on their screen at the same moment.
- **Forgot your passcode? → Erase everything** on the lock screen deletes the same, but **keeps the
  safety plan**: it was never encrypted, and someone locked out in a hard moment must not lose
  their trusted contact.

## Legal position (not legal advice)

- **India, DPDP Act 2023 and DPDP Rules 2025.** The rules were notified in November 2025 with most
  obligations phasing in over 18 months. In version 1 the developer collects no personal data:
  everything stays on the person's device. The moment any feature sends personal data to a server
  we control (sync, AI, feedback), Mindspace becomes a data fiduciary and needs: a clear notice,
  specific consent, purpose limits, security safeguards, breach reporting, a grievance contact,
  and verifiable parental consent for under-18s. Record that change in an ADR first.
- **Mental health data** is especially sensitive under the older SPDI Rules (2011) as well; treat
  any future server-side processing as high risk and do a data protection impact assessment.

## Privacy notice (draft, for the in-app About screen)

> **What Mindspace keeps, and where.** Everything you write stays in this browser on this device.
> We don't have a server, accounts, analytics or ads, so we can't see what you write.
>
> **Voice.** If you choose to speak, your browser turns your voice into text using its own online
> service (Google in Chrome, Apple in Safari). Mindspace never receives the audio.
>
> **Sharing in.** Text you share to Mindspace from another app goes into the writing box on this
> device. It becomes an entry only when you press Put it down. If you clear this site's data while
> the app stays installed, open Mindspace once before sharing to it again: until then a share goes to
> our web host instead, which doesn't accept it.
>
> **Your companion's name.** If you give your companion a name, it stays on this device and is
> only used to say hello. It isn't shown on the lock screen or on Help now. What you dress it in is kept
> on this device too. Playing with it is never recorded.
>
> **Who else could see it.** Anyone who can use this device and browser, and browser extensions you
> have installed. Turn on App lock in Settings to require a passcode and keep your thoughts
> encrypted on this device. If you forget the passcode, nobody can recover them, including us.
>
> **Deleting.** Delete any unload from History, or everything from Settings (your safety plan
> too). If you forget your passcode, you can erase everything except your safety plan. Clearing this
> site's data in your browser settings deletes everything. Your browser may keep old copies in its
> files for a while.
>
> **Backups.** Backup files are encrypted with a passphrase you choose. If you forget it, nobody can
> open the backup, including us.
