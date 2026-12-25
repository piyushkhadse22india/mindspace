# Store launch plan

**Status: on hold.** On 2026-12-25 the owner decided to stay on the web for now, so nothing here is being worked on and
nothing is paid for. People install Mindspace from the browser, for free, on Android and iPhone. The own web address and
the clinical review below still matter for the web app: they are in the [release checklist](release-checklist.md).

The rules below were read or searched on 2026-12-25. Google's help pages can't be opened from the build environment, so
points marked (search) come from search results. Check them all again before picking this up.

## Decisions

1. **No login and no profile.** Neither is needed to publish. Apple says an app without significant account-based features
   should be usable without a login (App Review Guideline 5.1.1(v)). An app that offers accounts must also offer deleting
   them, and accounts would mean a server, running costs and a breach risk. "No sign-up, and your thoughts stay on your
   phone" is our strongest promise. Look at this again only if sync between devices is ever built.
2. **Google Play first, Apple later.** Play costs US$25 once (search). Apple costs US$99 every year, and its guideline 4.2
   asks for more than a repackaged website, so an iPhone version needs native work. Until then iPhone users can add the
   web app to their home screen.
3. **A Trusted Web Activity**, built with Bubblewrap. It opens the live web app full screen inside Chrome: one codebase,
   the same encrypted storage, and updates without a store release.

## What has to come first

| #   | Step                                                 | Who                      | Why                                                                                                                                                                                                                       |
| --- | ---------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Own web address (ADR 0015)                           | Owner; then project      | Android checks a file at the root of the address, `/.well-known/assetlinks.json` (search). Mindspace doesn't own the root of its present one. Data doesn't move between addresses, so do it before people rely on the app |
| 2   | Clinical review of the crisis wording and hazard log | Owner finds a clinician  | The app asks about suicide. This shouldn't reach the public unreviewed                                                                                                                                                    |
| 3   | Usability test (M6)                                  | Owner, up to five adults | The kit is ready in `docs/research/`                                                                                                                                                                                      |
| 4   | Decide on the US$25                                  | Owner                    | The first cost in a project that is free so far                                                                                                                                                                           |

## Google Play, step by step

| Step                                                           | Who                           | Notes                                                                                                      |
| -------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Developer account, with ID check                               | Owner                         | In the owner's legal name. Check what is shown publicly before paying: sources differ on the address       |
| Privacy policy page on the web, linked in the app              | Project                       | Written from `docs/privacy/privacy.md`                                                                     |
| Android package, targeting API 36 or newer (search)            | Project                       | Uploaded by the owner; the signing key stays with the owner, never in the repository                       |
| Data safety form                                               | Project drafts, owner submits | Voice needs care: speech goes to the browser's speech service                                              |
| Health apps declaration (search)                               | Project drafts, owner submits | "Stress management, relaxation, mental acuity" looks closest                                               |
| Listing: icon, screenshots, text                               | Project                       | Must say that Mindspace is not a medical device and doesn't diagnose, treat, cure or prevent any condition |
| Content rating and audience                                    | Project drafts, owner submits | Adults                                                                                                     |
| Closed test: at least 12 testers for 14 days in a row (search) | Owner invites, project helps  | For new personal accounts. Invite 15 or more, in case someone leaves                                       |
| Apply for production                                           | Owner                         | Google reviews how the test went                                                                           |

## Order of work

1. While the owner sets up the web address: the privacy policy page, the listing text and screenshots, and drafts of the
   three forms.
2. After it is live: the Android package and a check on a real phone.
3. After the clinical review and the usability test: closed test, then production.

## Sources

- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and
  [what Apple's membership costs](https://developer.apple.com/programs/whats-included/)
- [Play Console: get started](https://support.google.com/googleplay/android-developer/answer/6112435)
- [Testing for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Target API level](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291) and
  [health content policy](https://support.google.com/googleplay/android-developer/answer/16679511)
- [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Trusted Web Activity integration guide](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide)
