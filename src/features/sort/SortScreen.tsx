import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import type { CompanionMood } from '../../components/Companion';
import { ProgressBar } from '../../components/ProgressBar';
import { ThoughtCard } from '../../components/ThoughtCard';
import { TouchCompanion } from '../../components/TouchCompanion';
import type { Thought } from '../../data/db';
import { keepStepWords } from '../../data/responses';
import {
  chooseOutcome,
  getThoughts,
  isThoughtDone,
  saveAnswers,
  settleDump,
  skipStep,
  summarise,
  type AnswerPatch,
  type OutcomeSummary,
} from '../../data/thoughts';
import {
  OUTCOME_ORDER,
  OUTCOMES,
  secondQuestionFor,
  suggestOutcome,
  toAnswers,
  type Answers,
  type Influence,
  type Intensity,
  type Outcome,
  type Timing,
} from '../../domain/routing';
import { RELEASE_START } from '../../domain/release';
import { needsSafetyCheck } from '../../domain/safety';
import { SOOTHE_START } from '../../domain/soothe';
import { ownStep } from '../../domain/step';
import { prefersReducedMotion } from '../../lib/motion';
import { useScreenStart, useTapWait } from '../../lib/useScreenStart';
import { useWayOutLight } from '../../lib/wayOutLight';
import type { SortAt } from '../../app/flow';
import { RespondStep } from '../respond/RespondStep';
import { saveWords, wordsLanded } from '../respond/saveWords';
import '../../styles/flow.css';

const INFLUENCE = [
  { value: 'yes', label: 'Yes' },
  { value: 'a-little', label: 'A little' },
  { value: 'no', label: 'No' },
] as const satisfies readonly { value: Influence; label: string }[];

const TIMING = [
  { value: 'now', label: 'Now' },
  { value: 'later', label: 'Later' },
] as const satisfies readonly { value: Timing; label: string }[];

const INTENSITY = [
  { value: 'strong', label: 'Strong' },
  { value: 'manageable', label: 'Manageable' },
] as const satisfies readonly { value: Intensity; label: string }[];

interface Props {
  dumpId: number;
  /** Where the person is (kept in the flow, so Help now and History return to it). */
  at: SortAt | null;
  /** Sets the starting place without a screen transition. */
  onPlace: (at: SortAt) => void;
  /** Moves to another card or step, as a screen change. */
  onMove: (at: SortAt) => void;
  /** One step back: the same as the browser's Back. */
  onBack: () => void;
  onSorted: (summary: OutcomeSummary) => void;
  /** Enough for now: what is done stays done, the rest waits on Unload. */
  onLeave: () => void;
  /** The entry is no longer there (deleted in History). */
  onGone: () => void;
  /** Words written in a step call for the safety question (H-30). */
  onSafetyQuestion: () => void;
  /** The companion may borrow a thought (PRD R31). Never once the safety question has come up. */
  mayPretend: boolean;
}

/** The first thought from `from` on (wrapping round) that isn't done yet, or -1. */
export function firstOpen(list: readonly Thought[], from = 0): number {
  const after = list.findIndex((t, i) => i >= from && !isThoughtDone(t));
  return after !== -1 ? after : list.findIndex((t) => !isThoughtDone(t));
}

/** Where to resume: the open step if a way out was chosen, otherwise its card (QA-1). */
const placeFor = (list: readonly Thought[], index: number): SortAt => ({
  ...idAt(list, index),
  index,
  view: list[index]?.outcome ? 'step' : 'card',
});

/** The thought at a place, to find it again by. */
function idAt(list: readonly Thought[], index: number): Pick<SortAt, 'thoughtId'> {
  const id = list[index]?.id;
  return id === undefined ? {} : { thoughtId: id };
}

/** One thought at a time, two taps, one suggested way out (spec M2), then its step (M3). */
export function SortScreen({
  dumpId,
  at,
  onPlace,
  onMove,
  onBack,
  onLeave,
  onSorted,
  onGone,
  onSafetyQuestion,
  mayPretend,
}: Props) {
  const [thoughts, setThoughts] = useState<Thought[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One move at a time: a double tap must never skip a card or repeat a step (QA-2).
  const busy = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // Back from the safety question before slow storage was done: what is still on its way counts.
    wordsLanded()
      .then(() => getThoughts(dumpId))
      .then((list) => {
        if (!cancelled) setThoughts(list);
      })
      .catch(() => {
        if (!cancelled) setError('Couldn’t open your thoughts. Please try again.');
      });
    return () => {
      cancelled = true;
    };
  }, [dumpId]);

  const finish = useCallback(
    () =>
      settleDump(dumpId)
        // Read again: the steps save their own answers.
        .then(() => getThoughts(dumpId))
        .then(
          (list) => {
            onSorted(summarise(list));
          },
          () => {
            setError('Couldn’t save that. Please try again.');
          },
        ),
    [dumpId, onSorted],
  );

  // Find the starting place once the thoughts are here (and again if `at` no longer fits).
  useEffect(() => {
    if (!thoughts) return;
    if (thoughts.length === 0) {
      onGone();
      return;
    }
    if (at && at.index < thoughts.length) {
      const here = thoughts[at.index]?.id;
      if (here === undefined || at.thoughtId === here) return;
      // Just stepped back to it: note which one it is.
      if (at.thoughtId === undefined) {
        onPlace({ ...at, thoughtId: here });
        return;
      }
    }
    // Others went from this entry in History: the same thought has a new place.
    const moved =
      at?.thoughtId === undefined ? -1 : thoughts.findIndex((t) => t.id === at.thoughtId);
    if (at && moved !== -1) {
      onPlace({ ...at, index: moved });
      return;
    }
    const open = firstOpen(thoughts);
    if (open === -1) void finish();
    else onPlace(placeFor(thoughts, open));
  }, [thoughts, at, onPlace, onGone, finish]);

  if (error) {
    return (
      <section className="screen">
        <p className="error" role="alert">
          {error}
        </p>
      </section>
    );
  }
  const index = at?.index ?? -1;
  const current = thoughts?.[index];
  if (!thoughts || current?.id === undefined || !at)
    return <section className="screen" aria-busy="true" />;
  const id = current.id;

  const patchLocal = (patch: Partial<Thought>): Thought[] => {
    const list = thoughts.map((t) => (t.id === id ? { ...t, ...patch } : t));
    setThoughts(list);
    return list;
  };

  const once = async (task: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await task();
    } finally {
      busy.current = false;
    }
  };

  const answer = (patch: AnswerPatch) => {
    patchLocal(patch);
    saveAnswers(id, patch).catch(() => {
      setError('Couldn’t save that answer. Please try again.');
    });
  };

  const choose = (outcome: Outcome, tookSuggestion: boolean) =>
    once(async () => {
      try {
        await chooseOutcome(id, outcome, tookSuggestion);
      } catch {
        setError('Couldn’t save that. Please try again.');
        return;
      }
      patchLocal({
        outcome,
        tookSuggestion,
        step: null,
        stepDone: null,
        stepFor: null,
        plannedFor: null,
        feeling: null,
        breathed: null,
        grounded: null,
        respondedAt: null,
      });
      onMove({ index, thoughtId: id, view: 'step' });
    });

  /** On to the next thought that isn't done, or the close when every one is. */
  const advance = async (list: readonly Thought[]) => {
    const nextIndex = firstOpen(list, index + 1);
    if (nextIndex === -1) await finish();
    else onMove({ ...idAt(list, nextIndex), index: nextIndex, view: 'card' });
  };

  // The step was saved (by the step itself), or skipped on purpose: either way it's done.
  const stepDone = () =>
    once(async () => {
      await advance(patchLocal({ respondedAt: Date.now() }));
    });
  const stepSkipped = () =>
    once(async () => {
      // Skipping leaves words begun in the box unsaid, except those that bring the question (H-30).
      const typed = at.words ?? '';
      const asks = needsSafetyCheck(typed);
      const keepWords = asks || needsSafetyCheck(current.step ?? '');
      try {
        const goOn = await saveWords(
          typed,
          async () => {
            if (asks) await keepStepWords(id, typed);
            await skipStep(id, { keepWords });
          },
          onSafetyQuestion,
        );
        if (!goOn) return;
      } catch {
        setError('Couldn’t save that. Please try again.');
        return;
      }
      await advance(patchLocal({ respondedAt: Date.now() }));
    });

  if (at.view === 'step' && current.outcome) {
    const soothe = at.soothe ?? SOOTHE_START;
    const release = at.release ?? RELEASE_START;
    const said = current.outcome === 'release' ? (ownStep(current).words ?? '') : '';
    return (
      <RespondStep
        key={`respond-${String(id)}`}
        outcome={current.outcome}
        thoughtId={id}
        thought={current.text}
        soothe={soothe}
        onSoothe={(next) => {
          const to = { ...at, soothe: next };
          if (next.stage === soothe.stage) onPlace(to);
          else onMove(to);
        }}
        release={release}
        onRelease={(next) => {
          onMove({ ...at, release: next });
        }}
        onReleaseWords={(next) => {
          onPlace({ ...at, release: next });
        }}
        said={said}
        onSaid={(words) => {
          setThoughts(
            (list) =>
              list?.map((t) =>
                t.id === id ? { ...t, step: words || null, stepFor: 'release' as const } : t,
              ) ?? null,
          );
        }}
        words={at.words ?? ownStep(current).words ?? ''}
        onWords={(words) => {
          patchLocal({ step: words || null, stepFor: words ? current.outcome : null });
          onPlace({ ...at, words });
        }}
        // Not for a strong feeling either: thinking about it differently is harder then (R31).
        mayPretend={
          mayPretend &&
          current.intensity !== 'strong' &&
          !needsSafetyCheck(current.text) &&
          // With words in the box it stays open: leaving it is what asks about them.
          !(release.draft === null && needsSafetyCheck(said))
        }
        partly={current.influence === 'a-little'}
        onSafetyQuestion={onSafetyQuestion}
        onDone={() => void stepDone()}
        onSkip={() => void stepSkipped()}
      />
    );
  }

  return (
    <SortCard
      key={id}
      thought={current}
      position={index + 1}
      total={thoughts.length}
      onAnswer={answer}
      onChoose={(o, took) => void choose(o, took)}
      onContinue={() => {
        if (current.respondedAt === null) onMove({ ...at, view: 'step' });
        else void once(() => advance(thoughts));
      }}
      onLeave={onLeave}
      {...(index > 0 ? { onBack } : {})}
    />
  );
}

/** The companion's mood for each suggested way out (docs/design/direction-d.md). */
export const SUGGESTION_MOOD: Record<Outcome, CompanionMood> = {
  act: 'happy',
  plan: 'curious',
  soothe: 'calm',
  release: 'calm',
};

interface CardProps {
  thought: Thought;
  position: number;
  total: number;
  onAnswer: (patch: AnswerPatch) => void;
  onChoose: (outcome: Outcome, tookSuggestion: boolean) => void;
  /** For a thought that already has a way out: on to its step, or past it if it's done. */
  onContinue: () => void;
  onLeave: () => void;
  onBack?: () => void;
}

type Panel = 'chosen' | 'suggestion' | 'other';

const labelOf = <T extends string>(options: readonly { value: T; label: string }[], value: T) =>
  options.find((o) => o.value === value)?.label ?? '';

/** Both answers in the person's own taps, e.g. "Yes · Now". */
function answersInWords(answers: Answers): string {
  const second =
    answers.influence === 'no'
      ? labelOf(INTENSITY, answers.intensity)
      : labelOf(TIMING, answers.timing);
  return `${labelOf(INFLUENCE, answers.influence)} · ${second}`;
}

function SortCard({
  thought,
  position,
  total,
  onAnswer,
  onChoose,
  onContinue,
  onLeave,
  onBack,
}: CardProps) {
  const headingRef = useScreenStart();
  // A thought with a way out shows it first (QA-8); "Choose another way" opens the choice again.
  const [panel, setPanel] = useState<Panel>(thought.outcome ? 'chosen' : 'suggestion');
  const [answeredHere, setAnsweredHere] = useState(false);
  // Once both questions are answered they fold into one row, until "Change" reopens them.
  const [reopened, setReopened] = useState(false);
  const focusNext = useRef<string | null>(null);
  // Arrow keys choose a radio just by reaching it, so they never fold the questions away.
  const arrowing = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const answers = toAnswers(thought.influence, thought.timing, thought.intensity);
  const suggestion = answers ? suggestOutcome(answers) : null;
  const second = thought.influence ? secondQuestionFor(thought.influence) : null;
  const chosen = panel === 'chosen' ? thought.outcome : null;
  const suggested = panel === 'suggestion' && suggestion ? suggestion.outcome : null;
  const folded = answers !== null && !reopened;

  useTapWait(`${panel}/${String(suggested)}/${String(folded)}`);
  useWayOutLight(chosen ?? suggested);

  // Keep keyboard and screen-reader focus on what replaced the control that was used (A11Y-2).
  useEffect(() => {
    if (!focusNext.current) return;
    document.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = null;
  }, [panel, folded]);

  // Bring a new suggestion into view (UX-5).
  useEffect(() => {
    if (!answeredHere || !suggested) return;
    const el = panelRef.current;
    // jsdom has no scrollIntoView; every browser does.
    if (el && 'scrollIntoView' in el) {
      el.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }, [suggested, answeredHere]);

  const answer = (patch: AnswerPatch) => {
    setAnsweredHere(true);
    // New answers mean a new suggestion: show it, not the list or the earlier choice.
    setPanel('suggestion');
    onAnswer(patch);
  };
  /** The second answer completes the pair: fold the questions away (WCAG 3.2.2). */
  const answerSecond = (patch: AnswerPatch) => {
    if (!arrowing.current) focusNext.current = '#answers-change';
    setReopened(arrowing.current);
    answer(patch);
  };
  const show = (next: Panel, focusId: string) => {
    focusNext.current = `#${focusId}`;
    setPanel(next);
  };

  const status = suggested
    ? `Suggestion: ${OUTCOMES[suggested].label}. ${OUTCOMES[suggested].benefit}.`
    : '';

  // On every card, in the same place: a way out of sorting that isn't only the browser's Back.
  const finishLater = (
    <button type="button" className="btn link" onClick={onLeave}>
      Finish later
    </button>
  );

  return (
    <section className="screen sort" aria-labelledby="sort-title">
      <ProgressBar done={position - 1} total={total} />
      <div className="sort-head">
        <h1 id="sort-title" className="sort-title" ref={headingRef} tabIndex={-1}>
          Thought {position} of {total}
        </h1>
        {onBack && (
          <button
            type="button"
            className="btn link sort-back"
            aria-label="Back to the previous thought"
            onClick={onBack}
          >
            Previous thought
          </button>
        )}
      </div>
      <ThoughtCard text={thought.text} />

      {folded ? (
        <div className="answers">
          <p>
            <span className="visually-hidden">Your answers: </span>
            {answersInWords(answers)}
          </p>
          <button
            type="button"
            id="answers-change"
            className="btn link"
            aria-label="Change your answers"
            onClick={() => {
              focusNext.current = '.questions input:checked';
              setReopened(true);
            }}
          >
            Change
          </button>
        </div>
      ) : (
        <div
          className="questions"
          onKeyDownCapture={(e) => {
            arrowing.current = e.key.startsWith('Arrow');
          }}
          onPointerDownCapture={() => {
            arrowing.current = false;
          }}
        >
          <ChoiceGroup
            legend="Can you do anything about this?"
            options={INFLUENCE}
            value={thought.influence}
            onChange={(influence) => {
              const changesQuestion = second !== null && secondQuestionFor(influence) !== second;
              answer(
                changesQuestion ? { influence, timing: null, intensity: null } : { influence },
              );
            }}
          />
          {/* Always takes its space, so the first question never moves under a finger. */}
          <div className="second-question">
            {second === 'timing' && (
              <ChoiceGroup
                legend="When does it need attention?"
                options={TIMING}
                value={thought.timing}
                onChange={(timing) => {
                  answerSecond({ timing });
                }}
              />
            )}
            {second === 'intensity' && (
              <ChoiceGroup
                legend="How strong is the feeling right now?"
                options={INTENSITY}
                value={thought.intensity}
                onChange={(intensity) => {
                  answerSecond({ intensity });
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Mounted before it has words, so the suggestion is announced when it appears (A11Y-5). */}
      <p className="visually-hidden" role="status">
        {status}
      </p>

      {!chosen && !suggestion && panel === 'suggestion' && <ActionDock>{finishLater}</ActionDock>}

      {chosen && (
        <>
          <section
            ref={panelRef}
            className={`suggestion filled outcome-${chosen}`}
            aria-labelledby="chosen-title"
          >
            <div className="suggestion-companion">
              <TouchCompanion mood={SUGGESTION_MOOD[chosen]} size={56} halo={false} />
            </div>
            <div className="suggestion-words">
              <h2 id="chosen-title" tabIndex={-1}>
                You chose: {OUTCOMES[chosen].label}
              </h2>
              <p className="suggestion-why">{OUTCOMES[chosen].description}</p>
              {thought.respondedAt !== null && <p className="suggestion-why">Done for now.</p>}
            </div>
          </section>
          <ActionDock>
            <button type="button" className="btn primary" onClick={onContinue}>
              Continue
            </button>
            <div className="dock-links">
              <button
                type="button"
                className="btn link"
                onClick={() => {
                  show('other', 'other-title');
                }}
              >
                Choose another way
              </button>
              {finishLater}
            </div>
          </ActionDock>
        </>
      )}

      {!chosen && suggestion && panel === 'suggestion' && (
        <>
          <section
            ref={panelRef}
            key={suggestion.outcome}
            className={`suggestion filled suggestion-pop outcome-${suggestion.outcome}`}
            aria-labelledby="suggestion-way suggestion-title"
          >
            <div className="suggestion-companion">
              <TouchCompanion mood={SUGGESTION_MOOD[suggestion.outcome]} size={56} halo={false} />
            </div>
            <div className="suggestion-words">
              <p id="suggestion-way" className="suggestion-way">
                {OUTCOMES[suggestion.outcome].label}
              </p>
              <h2 id="suggestion-title" tabIndex={-1}>
                {OUTCOMES[suggestion.outcome].benefit}
              </h2>
              <p className="suggestion-why">{suggestion.reason}</p>
            </div>
          </section>
          <ActionDock>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                onChoose(suggestion.outcome, true);
              }}
            >
              {OUTCOMES[suggestion.outcome].action}
            </button>
            <div className="dock-links">
              <button
                type="button"
                className="btn link"
                onClick={() => {
                  show('other', 'other-title');
                }}
              >
                Choose another way
              </button>
              {finishLater}
            </div>
          </ActionDock>
        </>
      )}

      {!chosen && panel === 'other' && (
        <>
          <section className="suggestion other rise" aria-labelledby="other-title">
            <h2 id="other-title" tabIndex={-1}>
              Which way out fits?
            </h2>
            <ul className="outcomes">
              {OUTCOME_ORDER.map((o) => (
                <li key={o}>
                  <button
                    type="button"
                    className={`btn outcome outcome-${o}`}
                    onClick={() => {
                      onChoose(o, o === suggestion?.outcome);
                    }}
                  >
                    <strong>{OUTCOMES[o].label}</strong>
                    <span>{OUTCOMES[o].description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <ActionDock>
            <div className="dock-links">
              {suggestion && (
                <button
                  type="button"
                  className="btn link"
                  onClick={() => {
                    show('suggestion', 'suggestion-title');
                  }}
                >
                  Back to the suggestion
                </button>
              )}
              {finishLater}
            </div>
          </ActionDock>
        </>
      )}
    </section>
  );
}
