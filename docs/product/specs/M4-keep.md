# M4 spec: Keep

Requirements R10–R12 in the [PRD](../PRD.md), plus deletion (promised in the privacy notice) and
editing a thought's way out (PRD principle 3). Status: built in `feat/m4-keep`.

## Navigation

The header gains **History** between the name and **Help now**. Views are addressed by link:
`#history`, `#data` (Your data) and `#help`; no hash is the main flow. Help now stays on every view.

## History (R10)

A plain list, newest first. No feed, streaks, counts of unfinished items or red badges.

- **Coming up**: thoughts planned for a time from the start of today onwards, soonest first, with
  "Tomorrow at 9:00 am" style times. This is the Later list from M3.
- **Everything else**: each unload with its date and its thoughts. A thought shows its way out and
  what was saved for it (step, planned time, feeling word). An unsorted unload shows its text and
  **Sort this**.
- **Search** filters by words in unloads and thoughts, ignoring case and accents. Every word must
  match. Runs on the device.
- **Change way out**: any thought's way out can be changed from History (the response, if any, stays).
- **Delete**: any unload can be deleted with its thoughts, after an inline "Delete this? It can't be
  undone." confirmation.

## Your data (`#data`)

- **Night mode**: Automatic (10 pm to 6 am) or Off. Default: Automatic.
- **Back up**: passphrase (at least 10 characters) entered twice, then an encrypted file downloads.
  "If you forget the passphrase, nobody can open this backup, including us."
- **Restore**: choose a backup file, enter its passphrase. Entries that aren't already here are added;
  nothing here is overwritten or deleted. Reports how many unloads were added.
- **Delete everything**: two-step confirmation, then all unloads, thoughts, drafts and settings go.
- Shows whether the browser has agreed to keep data under storage pressure.

## Backup format (ADR 0008)

```json
{
  "format": "mindspace-backup",
  "version": 1,
  "kdf": {
    "name": "PBKDF2",
    "hash": "SHA-256",
    "iterations": 600000,
    "salt": "<base64, 16 bytes>"
  },
  "cipher": { "name": "AES-GCM", "iv": "<base64, 12 bytes>" },
  "data": "<base64 ciphertext>"
}
```

The plaintext is JSON `{ schemaVersion, exportedAt, dumps, thoughts }`. The header fields are bound to
the ciphertext as AES-GCM additional data, so editing them makes decryption fail. Import validates
every field of every record and refuses files over 20 MB, more than 20,000 unloads, or iteration
counts outside 100,000–10,000,000.

## Night mode (R12)

Between 10 pm and 6 am local time (when Automatic):

- The Unload screen dims (warmer, lower-brightness colours that still meet WCAG AA) and says "It's
  late. Put it down, and leave the sorting for the morning."
- After **Put it down**: the safety check still runs when needed. Then, instead of Separate, the
  closing screen says "Saved. It'll be here in the morning." with **Sort it now instead**.
- Next time, the quiet "Sort what you put down earlier" link picks it up.
- Every other screen uses the same dim colours, except Help now, the safety question and the close
  after it, which look the same at any hour (H-17).

## Acceptance criteria

- Search: unit tests for case, accents, multiple words and no match.
- Night: unit tests at 21:59, 22:00, 05:59 and 06:00; setting Off disables it.
- Backup: round trip; wrong passphrase, edited header, edited ciphertext, malformed records, oversized
  files and out-of-range iterations all fail with a clear message and change nothing.
- Restore merges without duplicates and remaps thought → unload links.
- Delete removes an unload's thoughts; Delete everything leaves an empty database.
- axe clean on History, Your data and the night screens, light and dark.
