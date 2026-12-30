# Review of what happens when something breaks (ADR 0018)

Date: 2026-12-30. One separate reviewer agent, before merge. It reproduced its findings in Chromium or in
throwaway tests. No blocker, 2 high, 8 medium, 6 low. Fifteen are fixed, fourteen of them with tests; one is
written down.

| #       | Severity | Finding                                                                                                                               | What was done                                                                                     |
| ------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| REV8-1  | High     | If the app's script hung instead of failing, the page stayed empty: the browser was waiting to draw it                                | Nothing on the page waits for another file. How the message looks is written into the page itself |
| REV8-2  | High     | With the app lock on, an entry waiting for the safety question was not found again after a reload, and play was offered               | It is looked for once the lock is open                                                            |
| REV8-3  | Medium   | The box of "What would you tell a friend?" could close with crisis words in it when something changed around it, without the question | An open box with words stays open                                                                 |
| REV8-4  | Medium   | The question could pull someone out of Help now                                                                                       | It waits behind Help now                                                                          |
| REV8-5  | Medium   | It waited without end when storage didn't answer                                                                                      | It comes within half a second                                                                     |
| REV8-6  | Medium   | Separate stayed open on an entry deleted meanwhile, and couldn't save                                                                 | It goes to the start, as Sort did                                                                 |
| REV8-7  | Medium   | One damaged detail kept a whole entry, or its words, out of a backup, and nothing said so                                             | What can be read is kept; the person is told how many entries aren't complete                     |
| REV8-8  | Medium   | An entry with a damaged date wasn't in History at all                                                                                 | It comes last                                                                                     |
| REV8-9  | Medium   | Changing a way out in History could put away an entry whose question was still to come                                                | It stays among those to be sorted                                                                 |
| REV8-10 | Medium   | "Put something down" in History, or another entry, put an open question away                                                          | Only an answer, or erasing everything, does                                                       |
| REV8-11 | Low      | Words that couldn't be kept once were never tried again                                                                               | They are, at the next chance                                                                      |
| REV8-12 | Low      | Words over 200 characters aren't kept over a reload                                                                                   | **Written down** in H-30: a step holds 200, and the field says that they don't fit                |
| REV8-13 | Low      | A plan after the year 2100 was accepted, and then left out of a backup                                                                | It is refused, and says so                                                                        |
| REV8-14 | Low      | That the question came up stayed in a tab after everything was erased in another                                                      | It goes too                                                                                       |
| REV8-15 | Low      | Voice stopped and started again at once showed an error                                                                               | It listens                                                                                        |
| REV8-16 | Low      | How long the SBOM is kept, and two sentences in the documents, weren't as described                                                   | Corrected                                                                                         |

## Found by Safari's and Firefox's engines, and by random use

The browser tests now also run in both engines, and a script pressed and typed at random. Beside faults in the
tests themselves, they found these in the app:

- **Safari:** on a first visit, "A new version of Mindspace is ready" could appear, on top of "Start". An update is
  now told apart by whether something older is running. The message also waits until nobody is sorting, and
  lies where the page can be scrolled out from under it.
- **Safari:** while the app's script hung, nothing was drawn at all, and while its styles hung, the app started
  without them. The first needs something like a picture on the page; the second, that the app waits.
- **Safari:** a long thought could be trimmed without "Show all". Whether it is trimmed is now measured against
  its full height.
- **Safari:** time and date fields had no visible focus, and Release's buttons no ground of their own.
- **Random use, in Chromium:** a long link pasted while editing a thought made the page as wide as the link, with
  "Done" far off the screen. It was already so in the version before.
- **Firefox:** a row reached with Shift+Tab could stop partly behind the header. It is brought into view.
