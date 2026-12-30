# Release checklist

Work through this before inviting M6 testers (section A) and again before any public launch (section B).
Tick each item and note who did it and when. Items marked 👤 need the repository owner: they are
account or settings changes no one else can make.

## A. Before usability testing (M6)

### Repository and delivery

- [ ] 👤 **GitHub Pages:** Settings → Pages → Source: **GitHub Actions**. Then re-run the "Deploy to GitHub
      Pages" workflow and open https://piyushkhadse22india.github.io/mindspace/
- [ ] 👤 **Dependency graph** on (Settings → Code security), so the dependency-review check can run
- [ ] 👤 **Branch protection** on `main`: require the CI and end-to-end checks to pass and require a pull request
- [ ] 👤 **Two-factor authentication** on the owner's GitHub account (threat model G-04)
- [ ] 👤 **Private vulnerability reporting** on (Settings → Code security), as `SECURITY.md` promises
- [ ] Close stale Dependabot PRs that the ignore rules now cover; merge safe ones once CI is green
- [ ] Latest `main` deploy is green, and the live site shows the current version

### Safety (blocking)

- [ ] 👤 **Clinical review sign-off** by a qualified mental-health professional of: the Help now screen,
      the safety-check wording and phrase list (`src/domain/safety.ts`), the safety plan, the Soothe and
      Release copy, and the hazard log (`docs/safety/clinical-safety.md`). Record name, qualification and date
      in the hazard log's change log.
- [ ] Crisis numbers re-verified against official sources: Tele-MANAS 14416 / 1-800-891-4416, emergency 112. Update "Last verified" in `src/features/help/crisisResources.ts`. Date: \_\_\_\_\_
- [ ] Help now reachable in one tap from every screen, including the lock screen and night mode (tested by hand)
- [ ] Moderators have read the safety protocol in `docs/research/test-plan.md` and done the
      suicide-awareness course it names
- [ ] A pilot session run with made-up worries; it doesn't count as one of the five

### Privacy

- [ ] Privacy notice visible in the app (About or Settings), matching `docs/privacy/privacy.md`
- [ ] Voice notice names Google and Apple correctly
- [ ] No network requests besides the app's own files (end-to-end test passes on the live site)

### Quality, by hand

- [ ] TalkBack on Android Chrome: full flow, Help now, History, Settings
- [ ] VoiceOver on iPhone Safari: same
- [ ] 200% browser zoom and a 320 px wide screen: nothing cut off, no sideways scrolling
- [ ] Keyboard only on desktop: every action reachable with a visible focus ring
- [ ] Lighthouse (Chrome DevTools, mobile) on the live site: Accessibility 100, Best Practices ≥ 95,
      Performance ≥ 90, installable. Record scores: \_\_\_\_\_
- [ ] Install to home screen and work offline: Android Chrome ✅/❌ · iPhone Safari ✅/❌
- [ ] Share text into an installed Mindspace from another app, with Mindspace open and closed (Android)
- [ ] Touch the companion while writing: the keyboard stays open (Android Chrome, iPhone Safari)
- [ ] Press and hold the companion on Saved for a minute: no menu, no text selection, no scrolling
- [ ] "Gentle vibration" on: a short tap on Android; nothing breaks on iPhone, which has none
- [ ] The docked buttons sit above the home bar, and scroll away when the keyboard is open
- [ ] Backup on one phone, restore on a second phone, with the same passphrase
- [ ] App lock: lock, wrong passcode, unlock, Help now while locked, erase and start over

## B. Before a public launch

- [ ] Everything in section A, re-checked on the release build
- [ ] M6 blockers and majors fixed and retested
- [ ] 👤 **Licence decision** (open source or all rights reserved), with a `LICENSE` file
- [ ] 👤 **Own origin with security headers** (threat model G-01, G-05): create a free Cloudflare Pages
      project from this repository with the settings in [ADR 0015](../adr/0015-own-origin.md). The build
      already writes the headers. Do it before testers store things they care about: data doesn't move
      between addresses by itself.
- [ ] 👤 Decide whether to use a custom domain; if yes, enable HSTS
- [ ] Launch copy (`docs/marketing/launch-post.md`) checked for medical claims, and every number in it is true
- [ ] A way for people to report problems (GitHub issues or an email address) stated in the app and README

The app stores are on hold: Mindspace stays on the web for now (owner's decision, 2026-12-25). See the
[store launch plan](store-launch.md).
