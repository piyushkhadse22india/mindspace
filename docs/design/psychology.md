# The psychology behind the journey

Date: 2026-12-29. What each step of Mindspace rests on, where the journey fell short of it, and what was
changed. Written by an AI agent from published studies, mostly their abstracts and search summaries, not full
texts. No psychologist has reviewed it: that review is an open owner action.

**What this does not say.** The studies below tested ideas, mostly in laboratories, some with small
groups. None tested Mindspace. We therefore never say in the app that it treats, reduces or prevents
anything ([marketing claims](../safety/clinical-safety.md)).

## What people come for

A hypothesis from the owner's brief and the [benchmark](../product/competitive-benchmark.md), to be tested
in the [usability test](../research/test-plan.md), not from interviews.

| Layer      | "When my head won't stop, I want to…"                              | Compared with                                 |
| ---------- | ------------------------------------------------------------------ | --------------------------------------------- |
| Practical  | get it out of my head and know what, if anything, to do about it   | notes app, to-do list, voice note to a friend |
| Emotional  | feel lighter now, without going over it all again                  | scrolling, sleep, asking for reassurance      |
| Social     | not be a burden, and not be seen as someone who can't cope         | saying "I'm fine"                             |
| Set off by | lying awake, a message left unanswered, a decision, something said | doing nothing                                 |

The emotional job comes first. A flow that ends in a tidy list but a busy head has failed.

## Step by step

Strength: **A** several trials or a meta-analysis; **B** a few experiments; **C** one small study, or
clinical practice without a direct test.

| Step               | Principle                                                                                                                                                                 | Strength   | Before this change                                                                      | Verdict               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------- | --------------------- |
| Put it down        | Writing worries down first is where the NHS worry tree starts [1]                                                                                                         | C          | One box, no structure asked for                                                         | Keep                  |
| One thought a card | Concrete, separate and specific beats abstract and tangled [2]                                                                                                            | A          | Separate, then one at a time                                                            | Keep                  |
| Two questions      | Sorting worries into "can act" and "can't" is the worry tree's own logic [1]                                                                                              | C          | Same logic; strong feelings go to the body first                                        | Keep                  |
| "A little"         | Pointing at the part that can be influenced keeps the step concrete [2]                                                                                                   | B          | Treated exactly like "Yes"                                                              | **Changed**           |
| Act                | A small, concrete step is easier to start than a vague one: our reading of [2], not something it tested                                                                   | C          | The step was written down and never seen again                                          | **Changed**           |
| Plan               | Saying when, where and how makes it likelier that something gets done [16]; if-then plans help manage feelings [4]                                                        | A          | Only asked when                                                                         | **Changed**           |
| Plan               | A specific plan quiets an unfinished goal [3]. A to-do list at bedtime helped people fall asleep sooner, for one night [5]                                                | B          | The same                                                                                | **Changed**           |
| Worry time         | Postponing worry has a small effect on how long and how often people worry [6]                                                                                            | A          | Built (R26), optional                                                                   | Keep                  |
| Soothe             | Slow breathing with a longer out-breath lowers stress a little [7]                                                                                                        | A          | In for 4, out for 6                                                                     | Keep                  |
| Naming a feeling   | Can ease distress [8], but naming it right before trying to think differently made that harder [9]                                                                        | B, mixed   | Optional; followed by the body, not by thinking                                         | Keep, order matters   |
| Release            | Putting "I am having the thought that" in front of a hard sentence made it less uncomfortable, though not less believable [17]; saying a word over and over did both [10] | B          | Used. But it ended with "It was a thought, not a fact", which is untrue for a real loss | **Changed**           |
| Release            | People reason more wisely about a friend's problem than their own; stepping outside closes the gap [11]                                                                   | B          | Missing                                                                                 | **Added**             |
| After Release      | Trying to keep a thought away can bring it back [12]                                                                                                                      | A, debated | "Off it goes", as if it were gone for good                                              | **Changed**           |
| Saved              | Putting written worries physically away eased the feeling [13]                                                                                                            | C          | Said "You don't need to hold this right now", showed nothing                            | **Changed**           |
| Coming back        | People with GAD who checked found that most worries didn't come true, and worried less [14]                                                                               | B          | Not built                                                                               | Ask a clinician first |

## What was built

1. **Plan asks what, not only when.** After the time: "When it's time, I'll start with…" It can be left
   empty. When the plan comes back, its first step comes with it. Not asked for worry time, which is for
   sitting with a worry, not for a task.
2. **A small step comes back once.** Under "If you feel like it now:", Saved shows any step that isn't done
   yet, to tick. Only there: no reminders, no list of unfinished things, and never at night.
3. **"A little" gets its own question,** about the part that is yours to do.
4. **"Pretend it's mine."** In Release, the companion asks "What would you tell a friend?" Tap it, and it
   borrows the thought. You answer, and then see your own words: "Does it fit you, too?"
   - Only in Release, and not when they said that the feeling is strong: thinking differently costs more
     then [15], so Soothe stays with the body.
   - It is pretend, and says so. The companion has no needs (H-25). Its face stays plain: it can't know
     whether the thought is a small worry or a loss.
   - Some people are as harsh to a friend as to themselves. So the words are quoted as theirs ("You told
     me"), never said as the companion's own; the screen says that they don't have to fit and can still
     be changed; and an emptied box takes them away (H-30).
   - Never once the safety question has come up.
5. **Release tells the truth.** "It may float back. That's normal: you can let it pass again."
6. **The companion keeps your page.** On Saved it settles on the folded page like a paperweight.
7. **Words about suicide or self-harm in any step bring the safety question straight away.** Until now that
   happened only when the entry was opened again.

## How the ideas were scored

The same weights as the [interface upgrade](../product/specs/ui-upgrade.md): relief 25, safety 20, ease 15,
delight 15, access 10, effort 10 (5 is little work), evidence 5. Built from 70. Ruled out when safety or access
is 2 or less. The scores are one agent's judgement, not measurements. The safety question in steps (7) was
not scored: it closes a gap.

| Idea                                                             | Relief | Safety | Ease | Delight | Access | Effort | Evidence |  Score | Built                                            |
| ---------------------------------------------------------------- | -----: | -----: | ---: | ------: | -----: | -----: | -------: | -----: | ------------------------------------------------ |
| What the page looks like once saved: folded, under the companion |      3 |      5 |    5 |       5 |      5 |      4 |        2 | **85** | Yes                                              |
| "Pretend it's mine"                                              |      5 |      3 |    4 |       5 |      4 |      3 |        4 | **82** | Yes, with H-30                                   |
| A plan's first step                                              |      4 |      5 |    4 |       2 |      5 |      4 |        5 | **81** | Yes                                              |
| Honest words after Release                                       |      3 |      5 |    5 |       2 |      5 |      5 |        4 | **80** | Yes                                              |
| Its own question for "A little"                                  |      3 |      5 |    5 |       2 |      5 |      5 |        3 | **79** | Yes                                              |
| The small step, once more on Saved                               |      4 |      4 |    4 |       3 |      5 |      4 |        3 | **78** | Yes                                              |
| Show what you told a friend when a thought comes back            |      4 |      3 |    3 |       3 |      5 |      3 |        2 | **68** | No: R18 promises that no earlier words are shown |
| Did it happen?                                                   |      4 |      2 |    3 |       3 |      5 |      3 |        4 | **66** | Ruled out until a clinician has looked           |
| "How" in place of "Why"                                          |      3 |      3 |    3 |       2 |      4 |      2 |        4 | **58** | No, see below                                    |
| Rating a feeling from 0 to 10                                    |      2 |      2 |    2 |       1 |      4 |      4 |        3 | **46** | Ruled out                                        |
| Naming thinking errors                                           |      2 |      2 |    2 |       1 |      4 |      3 |        3 | **44** | Ruled out                                        |
| Streaks and reminders                                            |      1 |      1 |    3 |       3 |      4 |      3 |        2 | **43** | Ruled out                                        |

## What was left out, and why

| Idea                                                            | Why not now                                                                                                                                                    |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Did it happen?": check old worries against what came true [14] | The best tested idea that is missing. But the trial was with students with GAD, and it could hurt someone whose worry did come true. For the clinical reviewer |
| Spotting "Why…?" thoughts and suggesting "How…?"                | Good reason to think it helps [2]; correcting someone's words in a hard moment may not. Try the wording with people first                                      |
| Rating a feeling from 0 to 10, before and after                 | Turns relief into a score to achieve. "Lighter than before?" asks enough                                                                                       |
| Naming thinking errors ("catastrophising")                      | Reads as being told off without a therapist beside you                                                                                                         |
| Streaks and reminders to come back                              | Coming back daily isn't the aim. Checking and reassurance can keep worry going                                                                                 |

## Sources

1. NHS Every Mind Matters, [Tackling your worries](https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/self-help-cbt-techniques/tackling-your-worries) (seen as a search summary; the page couldn't be opened from the build machine).
2. Watkins et al., concreteness training: [2009](https://cdn2.psychologytoday.com/assets/attachments/84564/concretenesstrainingproofofprinciplejap2009.pdf), [2012 trial](https://pmc.ncbi.nlm.nih.gov/articles/PMC3359637).
3. Masicampo & Baumeister, 2011, [Consider it done!](https://pubmed.ncbi.nlm.nih.gov/21688924/)
4. Webb et al., 2012, [meta-analysis of if-then plans for managing feelings](https://www.socmot.uni-konstanz.de/sites/default/files/webb_schweiger_gallo_ea_2012.pdf).
5. Scullin et al., 2018, [bedtime writing](https://pmc.ncbi.nlm.nih.gov/articles/PMC5758411): 57 healthy young adults, one night in a sleep laboratory. It measured falling asleep, not worry.
6. [Worry postponement meta-analysis](https://scholarlypublications.universiteitleiden.nl/handle/1887/4105122), 2024: seven trials, 999 people, small effects.
7. [Breathwork meta-analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC9828383/), 2023; Balban et al., 2023, [longer out-breaths](https://pmc.ncbi.nlm.nih.gov/articles/PMC9873947).
8. Torre & Lieberman, 2018, [putting feelings into words](https://journals.sagepub.com/doi/10.1177/1754073917742706).
9. Nook, Satpute & Ochsner, 2021, [naming can get in the way](https://pmc.ncbi.nlm.nih.gov/articles/PMC9383041/).
10. Masuda et al., 2010, [defusion and distraction](https://pubmed.ncbi.nlm.nih.gov/19716550/).
11. Grossmann & Kross, 2014, [Solomon's paradox](https://pubmed.ncbi.nlm.nih.gov/24916084/): conflicts in relationships, in experiments.
12. Abramowitz et al., 2001, [meta-analysis](https://pubmed.ncbi.nlm.nih.gov/11434226/); Wang et al., 2020, [meta-analysis](https://www.psychologicalscience.org/journals/perspectives/1745691619898795/). Newer work questions how strong the effect is.
13. Li, Wei & Soman, 2010, [Sealing the emotions genie](https://www.psychologicalscience.org/journals/psychological-science/0956797610376653/). We found no independent replication, and a drawing on a screen isn't an envelope. A reason for a gentle picture, no more.
14. LaFreniere & Newman, [worry outcome journal](https://pmc.ncbi.nlm.nih.gov/articles/PMC7233480) and [how many came true](https://pmc.ncbi.nlm.nih.gov/articles/PMC6692212): 51 and 29 students.
15. Sheppes et al., [choosing how to manage a feeling](https://pmc.ncbi.nlm.nih.gov/articles/PMC3647109).
16. Gollwitzer & Sheeran, 2006, [meta-analysis of if-then plans](https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f): 94 tests, a medium to large effect.
17. Healy et al., 2008, [an experimental test of a defusion exercise](https://mural.maynoothuniversity.ie/id/eprint/4954/): 60 people without a diagnosis, sentences on a screen.
