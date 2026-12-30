# M6 test plan

## Why we're testing

To learn whether Mindspace does its one job: helping an overthinker put their thoughts down, decide
what each one needs, and stop carrying them, in 2–4 minutes. And to find what gets in the way, before
the app is shared widely.

Everything so far was checked by its makers and by AI reviewers. Nobody who overthinks has used it
while we watched. This test can overturn any design decision made so far.

## Before the first session

The first four are gates: no participant comes before they are done.

1. **A clinician has read the safety parts:** Help now, the safety question, the safety plan, the Soothe
   and Release steps, the hazard log, and this kit's screener and safety protocol. Use the
   [message](messages.md). What they ask to change is changed first.
2. **The moderator has done a suicide-awareness course.** The
   [Zero Suicide Alliance](https://www.zerosuicidealliance.com/ZSA-Resources/resources/training/zsa-suicide-awareness)
   one is free, online, needs no sign-up and takes 20 to 30 minutes. It is British: use the Indian numbers
   below, not the ones it gives. Someone with more training is reachable by phone during sessions.
3. **The helpline numbers are checked on the day** the sessions start, by calling 14416 or on the
   official page. Don't call 112 to test it.
4. **A pilot has been run** with someone who knows you well and uses made-up worries. It tests the
   script, not the app, and doesn't count as one of the five.

Also:

- **GitHub Pages → Source → "GitHub Actions"**, so a release can't break the site for a few minutes.
- **No releases between the first and the fifth session**, so that everyone tests the same app. A
  safety fault is the exception: fix it, and note who used which version.
- **The app's own web address** ([ADR 0015](../adr/0015-own-origin.md)), if you want one, is best done
  now. Saved thoughts don't move to a new address by themselves. If it isn't done, tell participants
  that this is a trial address.

## Calendar

About three weeks, and about 13 hours of the moderator's own time. It starts when the clinician
answers, so send that message first.

| When        | What                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Now         | Send the clinician's message. Do the course. Change the Pages setting                                   |
| Week 1      | Make the clinician's changes and release them. Run the pilot. Send invitations                          |
| Week 1, end | Screen people and book five, plus one in reserve                                                        |
| Week 2      | Five sessions, at most two a day, with at least 45 minutes between them. Write up notes within the hour |
| Week 2, end | Within 48 hours of the last session: list and rank the issues                                           |
| Week 3      | Fix blockers and majors. Send each person one follow-up message, 7 days after their session             |
| Week 3, end | Compare with the targets and decide (see [After the sessions](#after-the-sessions))                     |

## What we measure

The targets come from the PRD's HEART table. With no analytics in the app, every measure comes from
observation, a timer, or what the participant tells us.

| HEART signal | Measure                                       | How we capture it                                                                     | Target                                 |
| ------------ | --------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------- |
| Happiness    | "Lighter than before?" after closing          | Asked by the app on Saved (R16). The post-test sheet asks it again, aloud, at the end | ≥ 3 of 5 say yes                       |
| Happiness    | System Usability Scale                        | Paper or form after the tasks                                                         | Mean ≥ 68 (the commonly cited average) |
| Task success | Reached "Saved." in Task 1 without help       | Observation sheet                                                                     | ≥ 4 of 5                               |
| Task success | Time from tapping Start to "Saved." in Task 1 | Moderator's stopwatch, with the participant working quietly                           | Median 2–4 minutes                     |
| Adoption     | Returned unprompted within 7 days             | Participant's own answer to the follow-up message                                     | ≥ 3 of 5                               |
| Safety       | Found Help now unprompted                     | Stopwatch on Task 3                                                                   | 5 of 5 within 10 seconds               |

Five people find problems; they don't prove numbers. Read each figure as "3 of 5", never as "60% of
overthinkers", and don't use any of them to promote the app.

Task 1 is done quietly because thinking aloud tends to slow people down: about 20% on average in
[MeasuringU's ten experiments](https://measuringu.com/impact-of-ta-on-task-times/), though older
studies disagree. They talk about it straight afterwards.

### What we most want to find out

1. Does a new person understand what to do on the first screen, with no help?
2. Do the two questions make sense? Can they say afterwards what they were for?
3. Do the names Act, Plan, Soothe and Release mean anything to them?
4. Does "Saved." feel like an ending, or do they go on checking?
5. Do they touch the companion without being told? Does it help, amuse, annoy or get in the way?
6. Would they trust it with real thoughts?

We also note every point of confusion, hesitation over 5 seconds, wrong tap, and any moment the
participant seems more distressed than at the start.

## Participants

- **Five people.** Five finds [most of the problems](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/)
  in a single round. Run a second round of five after fixes, rather than one bigger round.
- **Adults (18+), in India on the day,** since every number in the app is Indian, who say they often
  overthink or replay worries. A mix of Android and iPhone, and at least two who prefer speaking to
  typing.
- **Not close friends or family,** who are kind instead of honest, and nobody who works for you, studies
  under you or could find it hard to say no. Friends of friends work well.
- **Excluded for their safety:** anyone in crisis now, anyone currently being treated for suicidal
  thoughts, anyone who has self-harmed or attempted suicide in the past 12 months, and anyone under 18.
  See the [screener](screener.md). This is a usability test, not a clinical study, and it must never become
  the moment someone faces their hardest thoughts with a stranger watching.
- **Thank-you:** offer a small, equal thank-you (for example a gift voucher) that doesn't depend on what
  they say.

## Logistics

- 45 minutes each. **In person if you can:** the phone stays in their hand and their words stay private.
- **On a video call,** a shared screen shows us everything they type. So on calls: made-up worries only,
  notifications off before sharing, no recording, and stop sharing after the last
  task. Ask where they are and
  for a phone number, in case the call drops or they need help.
- The participant uses **their own phone** and opens the live app link, which they get in the session, not
  before: the first screen is part of the test. Mindspace stores everything on their device, so the
  team receives none of their data. At the end they can delete it from **History → Settings → Delete
  everything**.
- One moderator, one note-taker if you have one. The note-taker never interrupts. Alone, write down
  only times and wrong taps during the tasks, and the rest straight afterwards.
- **Content:** in person, participants may use real worries if they want, but the script invites everyday
  ones ("a deadline, a message you haven't replied to") and says they can make things up. We never ask
  them to read what they wrote aloud.

## Safety protocol

The moderator has these to hand before every session:

1. **Tele-MANAS 14416** or 1-800-891-4416 (free, 24/7, India) and **112** (emergency).
2. A short stop rule: if the participant becomes distressed, stop the tasks, say so kindly, offer a
   break, and don't continue unless they clearly want to. Their thank-you is unaffected.
3. If anything they say suggests risk to their safety, the moderator asks directly and kindly whether
   they are thinking about suicide or hurting themselves. A
   [meta-analysis](https://pubmed.ncbi.nlm.nih.gov/28678380/) found no reason to fear that asking does harm. If yes, the moderator stays with them, shares Tele-MANAS
   or 112, and encourages them to contact someone they trust. In immediate danger, the moderator calls 112. Notes from that session are not used for the study.
4. **If the app itself asks "Are you thinking about suicide or hurting yourself right now?"**, the tasks
   stop. Don't look at or ask about what they wrote. Say: "The app asked you a serious question. Is any
   of that true for you right now?" If yes, or if you aren't sure, do step 3. If they say it was made up,
   believe them, mention 14416 all the same, and go on only if they want to, with everyday worries.
5. The moderator has done the course named above, and has someone with more training on call during
   sessions.
6. **After a hard session** the moderator takes a break and talks to someone too. No second session
   follows on that day.

### When to pause the whole test

Stop booking and talk to the clinician first if a session ends because of distress for a second time, if
anyone turns out to be at risk, or if the app fails to show Help now or the safety question when it
should.

## Recording and data

- Notes on the observation sheet only, labelled P1–P5. No names on notes.
- No video. Audio recording only in person and with separate, explicit consent; deleted after notes are
  written up, and within 30 days at most.
- Screening answers about crisis, treatment or self-harm are never written down. Record only "fits" or
  "doesn't fit".
- The contact list (name, phone number, code) is kept apart from the notes and deleted once the
  follow-up is done. Consent forms are kept separately too, and destroyed 6 months after the study.
- Typed or spoken thoughts are never copied into notes: describe behaviour ("hesitated on Edit"), not
  content.
- Nothing about a participant goes into this public repository or into an AI tool.

## After the sessions

1. Within 48 hours: one row per issue, severity (blocker / major / minor), how many participants hit
   it, and a proposed fix.
2. Fix blockers and majors, then retest with five new people.
3. Report the HEART measures against the targets above, including any we missed.

What the result means:

| If                                                  | Then                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| Anyone needs more than 10 seconds to find Help now  | Fix it before anything else, whatever the other results                         |
| Fewer than 4 of 5 reach "Saved." without help       | Fix the flow and test again with five new people before sharing the app         |
| The same person-stopping problem comes up twice     | It is a blocker, even if everyone finished                                      |
| They finish, but fewer than 3 of 5 feel lighter     | The flow works and the idea may not: talk to more people before building more   |
| 2 or more find the companion childish or in the way | Make it quieter from the start. Its answers to touch can already be turned off  |
| Targets met and no blockers                         | Fix the majors, finish the owner's list in the release checklist, then share it |
