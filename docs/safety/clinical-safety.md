# Clinical safety

Mindspace collects people's worries, sometimes at their lowest moments. This file is the hazard log,
modelled on the clinical risk management approach of NHS DCB0129 and the risk thinking of ISO 14971.
It must be reviewed by a qualified mental health professional before public launch.

## Regulatory position

Mindspace is designed as **general wellness software**: it helps people organise thoughts. It does
not diagnose, treat, monitor or predict any condition. India's CDSCO guidance on medical device
software excludes general wellness software; making treatment or diagnostic claims, or adding risk
prediction, could change that. Any such change needs regulatory advice first.

## Rules for safety-critical code

Files: `src/features/help/**`, `src/features/safety/**`, `src/domain/safety.ts`, `src/components/AppHeader.tsx`.
Changes need a second reviewer, updated tests, and an entry in the change log below.

## Hazard log

Severity 1 (minor) to 5 (catastrophic); likelihood 1 (very low) to 5 (very high), after controls.

| ID   | Hazard                                                                          | Possible harm                                    | Controls                                                                                                                                 | Sev | Lik | Verified by                                                         |
| ---- | ------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | --- | --- | ------------------------------------------------------------------- |
| H-01 | Wrong or outdated crisis number                                                 | Person in crisis can't reach help                | Numbers sourced from official sites with verification date; digits shown as text as well as links; unit test checks display matches dial | 5   | 1   | `crisisResources.test.ts`; re-verify every 3 months                 |
| H-02 | Help now hard to find                                                           | Delay reaching help                              | Button on every screen; `#help` deep link; focus moves to heading                                                                        | 5   | 1   | `App.test.tsx`, e2e                                                 |
| H-03 | Person in crisis gets journaling or AI instead of help                          | Escalation                                       | Help screen does no analysis and asks nothing; urgent instruction first                                                                  | 5   | 2   | Review; M5 adds direct question when distress is very high          |
| H-04 | App deepens rumination (endless review loop)                                    | Worse distress                                   | Deliberate closure; no streaks, feeds or counters; target 2–4 min                                                                        | 3   | 2   | M6 user testing                                                     |
| H-05 | Night-time notifications disturb sleep                                          | Worse sleep, distress                            | No notifications in version 1; later opt-in only                                                                                         | 3   | 1   | Code review                                                         |
| H-06 | Someone else reads private thoughts                                             | Conflict, shame, safety risk at home             | Local only; no notifications; app lock at M5                                                                                             | 4   | 3   | Threat model G-03                                                   |
| H-07 | Misleading claims ("treats anxiety")                                            | False reassurance, delayed care                  | Product principle 7; review of store and Reddit copy                                                                                     | 3   | 2   | Copy review                                                         |
| H-08 | Words lost on save or crash                                                     | Distress, loss of trust                          | Draft autosave and flush on hide; transactional save; error keeps text                                                                   | 2   | 1   | Unit and e2e tests                                                  |
| H-10 | A thought about suicide or self-harm is routed like any other (e.g. to Release) | Person feels dismissed; delay reaching help      | Phrase check before sorting asks directly and offers Help now; never scores; no match is never treated as safe                           | 5   | 2   | `safety.test.ts`, `App.test.tsx`; phrase list needs clinical review |
| H-11 | Routing suggests "Release" for something that needs action                      | Missed real problem                              | Suggestion is explained and always editable; Q1 asks about influence first                                                               | 2   | 2   | `routing.test.ts`                                                   |
| H-12 | Paced breathing causes dizziness                                                | Discomfort, alarm                                | Slow pace (4 in, 6 out) rather than fast; "Stop if you feel dizzy"; stop any time                                                        | 2   | 1   | Review                                                              |
| H-13 | Calendar file exposes a private thought on synced calendars                     | Disclosure to family, employer or cloud provider | Generic title only; thought text never written to the file                                                                               | 3   | 1   | `plan.test.ts`                                                      |
| H-14 | Unfinished steps turn into guilt                                                | Worse rumination                                 | No reminders, no undone counts, every step skippable                                                                                     | 2   | 1   | Code review                                                         |
| H-15 | Forgotten backup passphrase                                                     | Loss of saved thoughts and plans                 | Plain warning before backup; passphrase typed twice                                                                                      | 2   | 2   | Review                                                              |
| H-16 | Thoughts deleted by mistake                                                     | Distress, lost plans                             | Inline confirmation for one unload; two steps for everything                                                                             | 2   | 1   | `History.test.tsx`, `Data.test.tsx`                                 |
| H-17 | Night mode hides Help now or makes text hard to read                            | Delay reaching help at the riskiest hours        | Header and Help now unchanged; night colours checked for AA contrast                                                                     | 4   | 1   | e2e axe at night                                                    |
| H-09 | Risk score or label shown to the person                                         | Stigma, false safety                             | Not built (NICE NG225 advises against risk prediction tools)                                                                             | 4   | 1   | PRD non-goals                                                       |

## Change log

| Date       | Change                                                                    | Reviewer                |
| ---------- | ------------------------------------------------------------------------- | ----------------------- |
| 2026-12-16 | M4 history, backup, night mode (H-15 to H-17)                             | Pending clinical review |
| 2026-12-16 | M3 response steps (H-12 to H-14)                                          | Pending clinical review |
| 2026-12-16 | Safety check before sorting (H-10); phrase list in `src/domain/safety.ts` | Pending clinical review |
| 2026-12-15 | Initial Help now screen: Tele-MANAS 14416 / 1-800-891-4416, emergency 112 | Pending clinical review |
