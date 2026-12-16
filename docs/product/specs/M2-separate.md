# M2 spec: Separate

Requirements R6–R8 in the [PRD](../PRD.md). Status: built in `feat/m2-separate`.

## Flow

```
Unload ──Put it down──▶ [Safety check]* ──▶ Separate ──Looks right──▶ Sort (one card at a time) ──▶ Closed
                              │                 │
                              └─Yes / Not sure─▶ Help now
                                                └─Just save it──▶ Closed (dump stays unsorted)
```

\* Only when the dump contains a phrase on the safety list (see below).

A dump left unsorted can be resumed from a quiet "Sort what you put down earlier" link on the Unload
screen. No count, badge or colour: it must not read as an unfinished task (PRD principle 1).

## Separate: thought cards

The dump is split into cards automatically, then shown as an editable list.

Splitting rules (in `src/domain/split.ts`), applied in order:

1. Line breaks always split.
2. Sentence ends (`.`, `!`, `?`, `…`) followed by a space split.
3. Long unpunctuated stretches (over 20 words, typical of dictation) split before a joining phrase
   such as "and also", "but also", "plus", "on top of that", "another thing", "and then there's" or
   "what if", when at least three words remain on each side.
4. Fragments of one or two words join the card before them.
5. Exact duplicates (ignoring case and spacing) are dropped.
6. At most 12 cards; anything beyond joins the 12th.

Each card can be edited, joined with the next one, split at the cursor, or removed. At least one card
must remain. "Looks right" saves the cards; "Just save it" closes without sorting.

## Sort: one thought at a time, two taps

One card on screen, "Thought 2 of 4", and two questions. The second depends on the first, following
the practical-versus-hypothetical distinction used in CBT worry work.

| Q1: Can you do anything about this? | Q2                                              | Suggested way out                       |
| ----------------------------------- | ----------------------------------------------- | --------------------------------------- |
| Yes                                 | When does it need attention? **Now**            | **Act**: one small step now             |
| Yes                                 | **Later**                                       | **Plan**: park it with a time           |
| A little                            | **Now**                                         | **Act**: do the part you can            |
| A little                            | **Later**                                       | **Plan**                                |
| No                                  | How strong is the feeling right now? **Strong** | **Soothe**: calm the body first         |
| No                                  | **Manageable**                                  | **Release**: step back from the thought |

The suggestion shows its reason in one line ("You can do something, and it can wait"). The person
can take it or pick any of the four. Answers save as soon as they are given, so leaving mid-sort loses
nothing. "Back" returns to the previous card with its answers kept.

M2 records the chosen way out. The Act, Plan, Soothe and Release screens themselves arrive in M3.

## Safety check

Before separating, the dump is checked against a short list of phrases about suicide or self-harm
(English and common Hinglish). On a match, one screen asks:

> Some of what you wrote sounds really heavy. **Are you thinking about suicide or hurting yourself
> right now?**

"Yes" and "I'm not sure" open Help now; "No, I'm safe right now" continues. The check asks; it
never scores, labels or decides that someone is safe. No match does **not** mean safe, and nothing
in the app says it does. See hazard H-10.

## Acceptance criteria

- Splitting: unit tests for every rule above, including unpunctuated dictation.
- Routing: a test for each of the six rows; every outcome can be overridden.
- Data: schema v2 opens a v1 database with dumps intact; answers persist per card.
- Resume: closing the app mid-sort and returning resumes at the first card without a way out.
- Safety: matching text shows the check before any sorting; Yes and Not sure open Help now.
- Accessibility: axe clean on every new screen; questions are radio groups with visible labels.

## Edge cases

| Case                              | Behaviour                                                   |
| --------------------------------- | ----------------------------------------------------------- |
| Dump is one short sentence        | One card; Separate still shown so the person can split it   |
| Person removes every card but one | Remove is disabled on the last card                         |
| Card edited to empty              | Not saved; "Looks right" disabled until every card has text |
| Help now opened mid-sort          | Returns to the same card afterwards                         |
