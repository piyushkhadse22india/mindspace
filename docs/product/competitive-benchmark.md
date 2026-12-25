# Competitive benchmark

Status: December 2026 · Owner: product strategy · Companion: [roadmap-next.md](roadmap-next.md)

**Bottom line.** No app in this set does what Mindspace does in one short session: split a brain dump into
separate thoughts, give each one a way out, and then deliberately stop. The closest products either
**collect** (Daylio, How We Feel, DayTape), **converse** (Rosebud, Mindsera) or **coach** (WorryTree,
Clarity). The big AI journals charge US$13–15 a month and send entries to cloud AI providers. Mindspace
is free, keeps everything on the phone, and has India-specific crisis support. To win, we should make the
loop _close better_: plans that come back at their time, loops spotted on the device, and faster capture.
We should not copy features built around engagement.

Facts below were refreshed with web searches in December 2026. App Store copy is marketing, prices vary
by country, and anything we couldn't confirm is marked _unverified_. Mindspace's column describes
`main` plus the approved Direction D look.

## At a glance

| App              | What it is                             | Price (USD, where stated)                                                                                                                                                                                                           | Data model                                                                                                                                                                                                                                           |
| ---------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mindspace**    | Unload → separate → sort → close       | Free, no paid tier                                                                                                                                                                                                                  | On device only; optional app lock with encryption at rest; encrypted backups                                                                                                                                                                         |
| Rosebud          | AI journal with memory and voice       | Bloom $12.99/mo or $107.99/yr; no free plan since 30 Sep 2026 per one review ([mylifenote](https://blog.mylifenote.ai/rosebud-review/)), App Store still lists free + IAP ([App Store](https://apps.apple.com/us/app/id6451135127)) | Cloud; entries sent to AI providers, anonymised per its policy ([Macaron review](https://macaron.im/blog/rosebud-ai-journaling-app-review-2026))                                                                                                     |
| Mindsera         | AI journal with frameworks and mentors | Genius $14.99/mo or $129/yr ([mylifenote](https://blog.mylifenote.ai/mindsera-review/), a competitor's blog)                                                                                                                        | Cloud; sources conflict on end-to-end encryption ([iTechGuides](https://itechguides.com/products/mindsera)), _unverified_                                                                                                                            |
| How We Feel      | Emotion check-ins, nonprofit           | Free, donations ([App Store](https://apps.apple.com/us/app/how-we-feel/id1562706384?uo=4))                                                                                                                                          | On device unless you opt in to anonymised research sharing, per its listing ([App Store](https://apps.apple.com/ca/app/id1562706384))                                                                                                                |
| Stoic            | Guided journal and mood trends         | Free core; premium tiers vary by country, e.g. lifetime $199.99 in the US ([App Store](https://apps.apple.com/us/app/stoic/id1312926037))                                                                                           | iCloud sync (premium); therapist export ([App Store](https://apps.apple.com/us/app/stoic/id1312926037))                                                                                                                                              |
| Finch            | Virtual pet for self-care goals        | Free core; Finch Plus IAP, pricing unclear ([App Store](https://apps.apple.com/app/id1528595748))                                                                                                                                   | _Unverified_                                                                                                                                                                                                                                         |
| WorryTree        | CBT worry tool                         | Free core; Plus about £1.99/mo per a third party ([App Store](https://apps.apple.com/us/app/worrytree-anxiety-relief/id1452435581?uo=4))                                                                                            | _Unverified_; the UK listing now shows the name "Luma" ([App Store UK](https://apps.apple.com/gb/app/luma-stop-overthinking/id1452435581))                                                                                                           |
| Daylio           | Two-tap mood and habit tracker         | Premium about $4.99/mo or $35.99/yr ([ChoosingTherapy](https://www.choosingtherapy.com/daylio-app-review/))                                                                                                                         | Local storage; PIN may be premium-only; cloud backup without end-to-end encryption per one analysis ([Headway](https://makeheadway.com/blog/daylio-review/)), _partly unverified_                                                                    |
| Bearable         | Symptom and mood correlations          | Premium $34.99/yr or $6.99/mo ([ChoosingTherapy](https://www.choosingtherapy.com/bearable-app-review/))                                                                                                                             | Server storage, encrypted per the developer ([Google Play](https://play.google.com/store/apps/details?id=com.bearable)); improved since 2022 per Mozilla ([Privacy Not Included](https://www.mozillafoundation.org/en/privacynotincluded/bearable/)) |
| DayTape          | One-tap voice capture and summaries    | _Unverified_                                                                                                                                                                                                                        | On-device speech, then transcript text to a cloud AI provider, per its privacy page at the time of our earlier research ([DayTape privacy](https://daytape.ai/privacy)), not re-verified                                                             |
| Calm / Headspace | Meditation libraries                   | Subscription, _unverified here_                                                                                                                                                                                                     | Cloud accounts. Relevant only for breathing and sleep content                                                                                                                                                                                        |

The sector's baseline on privacy is poor. In 2023, Mozilla put warning labels on 59% of the top mental
health apps it reviewed, and said 40% had got worse in a year
([Mozilla Foundation](https://www.mozillafoundation.org/en/blog/shady-mental-health-apps-inch-toward-privacy-and-security-improvements-but-many-still-siphon-personal-data/)).

## Capabilities side by side

✓ = yes · ◐ = partly or paid only · ✗ = no · ? = couldn't verify

| Capability                                   | Mindspace                 | Rosebud                 | Mindsera     | How We Feel   | Stoic     | Finch            | WorryTree                               | Daylio  | DayTape        |
| -------------------------------------------- | ------------------------- | ----------------------- | ------------ | ------------- | --------- | ---------------- | --------------------------------------- | ------- | -------------- |
| **Capture**: free text                       | ✓                         | ✓                       | ✓            | ✓             | ✓         | ◐                | ✓                                       | ◐       | ◐              |
| **Capture**: voice                           | ✓ (browser)               | ◐ paid                  | ◐ paid       | ✓ memos       | ?         | ?                | ?                                       | ◐       | ✓              |
| **Capture**: one-tap from home screen        | ✗ (gap)                   | ?                       | ◐ watch      | ?             | ?         | ✓ widget         | ?                                       | ?       | ✓              |
| **Structure**: splits a dump into thoughts   | ✓                         | ✗                       | ✗            | ✗             | ✗         | ✗                | ◐ one worry                             | ✗       | ◐ action items |
| **Structure**: a way out per thought         | ✓ Act/Plan/Soothe/Release | ✗                       | ◐ frameworks | ◐ strategies  | ✗         | ✗                | ✓ CBT tree                              | ✗       | ◐ actions      |
| **Structure**: plans come back at their time | ◐ calendar file only      | ?                       | ?            | ✗             | ✗         | ◐ goals          | ?                                       | ◐ goals | ?              |
| **Support**: emotion labelling               | ✓ 12 words                | ◐                       | ✓            | ✓ (signature) | ✓         | ◐                | ✓                                       | ✓       | ✗              |
| **Support**: regulation exercise             | ◐ breathing only          | ◐                       | ◐            | ✓ several     | ◐         | ✓                | ◐                                       | ✗       | ✗              |
| **Support**: recurring-theme insight         | ✗ (gap)                   | ✓ memory                | ✓            | ✓ trends      | ✓ trends  | ◐                | ◐                                       | ✓ stats | ✓ recaps       |
| **Safety**: crisis screen always one tap     | ✓ India numbers + plan    | ?                       | ?            | ?             | ?         | ?                | ?                                       | ✗       | ✗              |
| **Safety**: direct suicide question          | ✓ on phrase match         | ?                       | ?            | ?             | ?         | ?                | ?                                       | ✗       | ✗              |
| **Privacy**: works with no account           | ✓                         | ✗                       | ✗            | ✓             | ✓         | ?                | ?                                       | ✓       | ?              |
| **Privacy**: no third-party AI               | ✓                         | ✗                       | ✗            | ◐ optional    | ◐ AI tier | ?                | ◐ (Gemini for habits, earlier research) | ✓       | ✗              |
| **Privacy**: encryption at rest on device    | ✓ optional lock           | ?                       | ?            | ?             | ?         | ?                | ?                                       | ◐       | ?              |
| **Engagement**: streaks or pet care          | ✗ by design               | ?                       | ?            | ✗             | ◐         | ✓ core           | ✗                                       | ✓       | ✗              |
| **Engagement**: deliberate session end       | ✓                         | ✗                       | ✗            | ◐             | ✗         | ✗                | ◐                                       | ✓ quick | ◐              |
| **Accessibility**: WCAG 2.2 AA tested        | ✓ automated + manual plan | ?                       | ?            | ?             | ?         | ?                | ?                                       | ?       | ?              |
| **Languages**: Hindi                         | ✗ (gap)                   | ◐ voice in 20 languages | ◐ beta       | ?             | ?         | ◐ store in Hindi | ?                                       | ?       | ?              |
| **Price** for full use                       | Free                      | ~$108/yr                | ~$129/yr     | Free          | Varies    | Varies           | Free core                               | ~$36/yr | ?              |

Sources for each cell are in the table above, or are in the app's own listing. Finch's widget is
described by [Deconstructor of Fun](https://www.deconstructoroffun.com/blog/x0hd2ssr80y5n7gv0w967pg7hwd7tl);
the How We Feel data-transfer complaint and Rosebud's stalled-recording report come from App Store reviews
quoted by [the App Store listing](https://apps.apple.com/ca/app/id1562706384) and
[Macaron](https://macaron.im/blog/rosebud-ai-journaling-app-review-2026). WorryTree's Gemini use comes from
our earlier research on its privacy policy ([WorryTree](https://www.worry-tree.com/privacy-policy)) and was
not re-checked. Cells we couldn't confirm are marked ? rather than guessed.

## Where competitors are stronger

1. **Seeing patterns over time.** Rosebud's memory, How We Feel's trends, Daylio's statistics and Bearable's
   correlations show people what keeps coming up. Mindspace saves everything but shows no patterns.
2. **Plans that come back.** Our Plan ends in a calendar file. Nothing in the app brings a planned thought
   back when its time comes, so the loop doesn't fully close.
3. **More than one way to calm down.** How We Feel and Finch offer several short regulation tools. We have
   one 60-second breathing exercise.
4. **Getting in fast.** Finch's widget and DayTape's one-tap recording make capture nearly instant. We need
   an open app and two taps.
5. **Language reach.** Wysa announced a Hindi version, citing a language barrier for Hindi speakers in
   India ([Wysa](https://blogs.wysa.io/blog/wysa-news/wysa-to-develop-hindi-version-of-worlds-most-popular-mental-health-app)).
   Commentary argues regional-language material must reflect culture, not literal translation
   ([The Quint](https://www.thequint.com/news/india/indians-lag-behind-in-mental-health-talks-language-barrier-may-be-the-reason)).

## Where Mindspace is uniquely placed

- **The loop itself.** Splitting a dump into thoughts and sorting each one is unclaimed ground. WorryTree is
  closest, but it works on one worry at a time.
- **Privacy that is true by construction.** There's no server, account, analytics or third-party AI, and
  encryption at rest is optional. Mozilla's findings show how rare this is in the sector.
- **Free, with no paid tier to protect.** The leading AI journals cost about $108–129 a year, and
  reviewers note their free tiers are thin or gone
  ([mylifenote on Mindsera](https://blog.mylifenote.ai/mindsera-review/)).
- **Safety design.** Help now is on every screen, including while locked. A safety plan, Tele-MANAS and 112
  are built in, and the app asks directly instead of scoring.
- **Calm by design.** There are no streaks or pet to feed. Finch critiques question whether gamification
  builds intrinsic motivation ([Pratt IxD](https://ixd.prattsi.org/2026/02/design-critique-finch-self-care-pet-ios-app/)),
  and Bearable users call repeated prompts invasive ([App Store](https://apps.apple.com/app/id1482581097)).

## What users complain about that we can win on

| Complaint in competitors                                  | Mindspace answer                                      |
| --------------------------------------------------------- | ----------------------------------------------------- |
| Paywalls on core features, free plans removed             | Everything free, permanently: no servers to pay for   |
| Voice recordings lost when transcription stalls (Rosebud) | Drafts save as you go and immediately when hidden     |
| Moving data to a new phone is hard (How We Feel)          | Encrypted backup and merge-only restore already exist |
| Too many prompts and notifications (Bearable)             | No notifications; opt-in only if ever added           |
| Unclear privacy, conflicting claims (Mindsera, Daylio)    | One page that says plainly where every byte lives     |

## Companions and touch (added 2026-12-25)

A second look at the market, for the decision in [the UI spec](specs/ui-upgrade.md): how the best
apps make a character or a touch feel good, and what the studies say. Entries marked † were read in
full; the others come from search summaries, so check a figure before quoting it elsewhere.

| What we looked at                                       | What we took, or left                  | Source                                                                                                                |
| ------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Finch: petting the bird                                 | A tap answered with warmth             | [Engadget](https://www.engadget.com/apps/this-self-care-virtual-pet-is-helping-me-get-my-act-together-160027169.html) |
| Finch: a bird that is happier the more you complete     | Left out: rest would feel like neglect | [Slate](https://slate.com/technology/2026/09/finch-app-self-care-wellness-review.html)                                |
| Duolingo: characters driven by state machines           | A small, fixed set of reactions        | [Duolingo](https://blog.duolingo.com/world-character-visemes)                                                         |
| Not Boring Habits: layered feedback, hold to complete † | Squash and spring; explosions left out | [Apple](https://developer.apple.com/news/?id=9ab1g4r3)                                                                |
| Bears Gratitude: straight into writing †                | A one-screen Welcome                   | [Apple](https://developer.apple.com/news/?id=i74v3f4r)                                                                |
| Gentler Streak: "it guided, but it didn't push" †       | Tone of Saved and the plan check-in    | [Apple](https://developer.apple.com/news/?id=3m0ht22s)                                                                |
| Apple Watch: Breathe                                    | Press and hold to breathe together     | [Apple Support](https://support.apple.com/en-gw/guide/watch/apd371dfe3d7/7.0/watchos)                                 |
| How We Feel: motion and haptic controls                 | One "Comfort" section                  | [App Store](https://apps.apple.com/us/app/how-we-feel/id1562706384)                                                   |
| Haptics: short, sparing, optional †                     | One short tap, off by default          | [Apple guidelines](https://developer.apple.com/design/human-interface-guidelines/playing-haptics)                     |

| Study                                                                                                                                                                              | What it suggests                                    | Strength                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------- |
| [A huggable breathing device](https://pubmed.ncbi.nlm.nih.gov/35263344/)                                                                                                           | Matched a guided meditation before a test (n = 129) | Moderate; a physical object                                     |
| [A vibrating breathing pacer](https://wehab.stanford.edu/research/pivplusplus)                                                                                                     | A small drop in anxiety (d = 0.33)                  | Moderate; a companion study found no link with slower breathing |
| [Stroking a breathing robot](https://www.cs.ubc.ca/labs/spin/sites/default/files/local_pdfs/Design_and_Evaluation_of_a_Touch-Centered_Calming_Interaction_with_a_Social_Robot.pdf) | Lower heart rate in a lab                           | Weak for a screen                                               |
| [Touch, a review of 137 studies](https://pubmed.ncbi.nlm.nih.gov/38589702/)                                                                                                        | Touch helps mental health                           | Strong, but for physical touch                                  |
| [Nine months with a virtual pet](https://research.chalmers.se/en/publication/552903)                                                                                               | Use can drift towards rewards                       | Very weak: one person                                           |

Nothing we found tests stroking a character on a phone, so Mindspace claims no benefit from it.
