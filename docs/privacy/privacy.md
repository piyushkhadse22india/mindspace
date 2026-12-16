# Privacy

## Data inventory

| Data                                                                                      | Purpose                                 | Stored                                                                                 | Leaves the device?                                                                                        | Kept                                                                    |
| ----------------------------------------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Dump text                                                                                 | The core feature                        | IndexedDB                                                                              | No                                                                                                        | Until the person deletes it (History, or Your data → Delete everything) |
| Draft text                                                                                | Not losing words                        | IndexedDB                                                                              | No                                                                                                        | Until saved or cleared                                                  |
| Thought cards and sorting answers (influence, timing or feeling strength, chosen way out) | Separating and sorting (M2)             | IndexedDB                                                                              | No                                                                                                        | With their dump                                                         |
| Responses: small step, planned time, feeling word, whether breathing was done             | Act, Plan, Soothe, Release (M3)         | IndexedDB                                                                              | No. A calendar file is created only when asked, and holds a generic title and the time, never the thought | With their dump                                                         |
| Voice audio                                                                               | Speech to text                          | Not stored                                                                             | Yes, to the browser's speech service (Google/Apple), only after consent                                   | Per that vendor's policy                                                |
| Voice consent (version, time)                                                             | Record of informed consent              | IndexedDB                                                                              | No                                                                                                        | Until site data is cleared                                              |
| "Lighter than before?" answer (yes or no)                                                 | Knowing whether a session helped (R16)  | IndexedDB, on the unload                                                               | No                                                                                                        | With the unload                                                         |
| Night mode setting                                                                        | Dimming late at night                   | IndexedDB                                                                              | No                                                                                                        | Until changed or deleted                                                |
| Safety plan: a trusted person's name and phone number, up to three things that help       | Shown on Help now in a crisis (R13)     | IndexedDB settings; not encrypted by the app lock, so it can be read without unlocking | No                                                                                                        | Until edited, removed, or Delete everything                             |
| App lock record: salt and wrapped data key, never the passcode                            | Unlocking the encrypted data (ADR 0009) | IndexedDB                                                                              | No                                                                                                        | Until the lock is turned off or everything is erased                    |
| Backup file                                                                               | Keeping data safe, moving devices       | Wherever the person saves it                                                           | Only if the person moves it; always encrypted with their passphrase (ADR 0008)                            | Up to the person                                                        |

Mindspace has no server, accounts, analytics, cookies or advertising.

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
> **Who else could see it.** Anyone who can use this device and browser, and browser extensions you
> have installed. Turn on App lock in Your data to require a passcode and keep your thoughts
> encrypted on this device. If you forget the passcode, nobody can recover them, including us.
>
> **Deleting.** Delete any unload from History, or everything from Your data. Clearing this site's
> data in your browser settings also deletes everything.
>
> **Backups.** Backup files are encrypted with a passphrase you choose. If you forget it, nobody can
> open the backup, including us.
