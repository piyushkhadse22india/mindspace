import { useCallback, useEffect, useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { Companion, type CompanionMood } from '../../components/Companion';
import { ProgressBar } from '../../components/ProgressBar';
import type { Thought } from '../../data/db';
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
  type Influence,
  type Intensity,
  type Outcome,
  type Timing,
} from '../../domain/routing';
import { prefersReducedMotion } from '../../lib/motion';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import type { SortAt } from '../../app/flow';
import { RespondStep } from '../respond/RespondStep';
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
  /** The entry is no longer there (deleted in History). */
  onGone: () => void;
}

/** The first thought from `from` on (wrapping round) that isn't done yet, or -1. */
export function firstOpen(list: readonly Thought[], from = 0): number {
  const after = list.findIndex((t, i) => i >= from && !isThoughtDone(t));
  return after !== -1 ? after : list.findIndex((t) => !isThoughtDone(t));
}

/** Where to resume: the open step if a way out was chosen, otherwise its card (QA-1). */
const placeFor = (list: readonly Thought[], index: number): SortAt => ({
  index,
  view: list[index]?.outcome ? 'step' : 'card',
});

/** One thought at a time, two taps, one suggested way out (spec M2), then its step (M3). */
export function SortScreen({ dumpId, at, onPlace, onMove, onBack, onSorted, onGone }: Props) {
  const [thoughts, setThoughts] = useState<Thought[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One move at a time: a double tap must never skip a card or repeat a step (QA-2).
  const busy = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getThoughts(dumpId)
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
    (list: readonly Thought[]) =>
      settleDump(dumpId).then(
        () => {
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
    if (at && at.index < thoughts.length) return;
    const open = firstOpen(thoughts);
    if (open === -1) void finish(thoughts);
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
        plannedFor: null,
        feeling: null,
        breathed: null,
        respondedAt: null,
      });
      onMove({ index, view: 'step' });
    });

  /** On to the next thought that isn't done, or the close when every one is. */
  const advance = async (list: readonly Thought[]) => {
    const nextIndex = firstOpen(list, index + 1);
    if (nextIndex === -1) await finish(list);
    else onMove({ index: nextIndex, view: 'card' });
  };

  // The step was saved (by the step itself), or skipped on purpose: either way it's done.
  const stepDone = () =>
    once(async () => {
      await advance(patchLocal({ respondedAt: Date.now() }));
    });
  const stepSkipped = () =>
    once(async () => {
      try {
        await skipStep(id);
      } catch {
        setError('Couldn’t save that. Please try again.');
        return;
      }
      await advance(patchLocal({ respondedAt: Date.now() }));
    });

  if (at.view === 'step' && current.outcome) {
    return (
      <RespondStep
        key={`respond-${String(id)}`}
        outcome={current.outcome}
        thoughtId={id}
        thought={current.text}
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
        if (current.respondedAt === null) onMove({ index, view: 'step' });
        else void once(() => advance(thoughts));
      }}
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
  onBack?: () => void;
}

type Panel = 'chosen' | 'suggestion' | 'other';

function SortCard({ thought, position, total, onAnswer, onChoose, onContinue, onBack }: CardProps) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  // A thought with a way out shows it first (QA-8); "Change" opens the choice again.
  const [panel, setPanel] = useState<Panel>(thought.outcome ? 'chosen' : 'suggestion');
  const [answeredHere, setAnsweredHere] = useState(false);
  const focusNext = useRef<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const answers = toAnswers(thought.influence, thought.timing, thought.intensity);
  const suggestion = answers ? suggestOutcome(answers) : null;
  const second = thought.influence ? secondQuestionFor(thought.influence) : null;
  const chosen = panel === 'chosen' ? thought.outcome : null;

  // Keep keyboard and screen-reader focus on the panel that replaced the button (A11Y-2).
  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [panel]);

  // Bring a new suggestion and its button into view (UX-5).
  const suggested = panel === 'suggestion' && suggestion ? suggestion.outcome : null;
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
  const show = (next: Panel, focusId: string) => {
    focusNext.current = focusId;
    setPanel(next);
  };

  const status = suggested
    ? `Suggestion: ${OUTCOMES[suggested].label}. ${OUTCOMES[suggested].description}`
    : '';

  return (
    <section className="screen sort" aria-labelledby="sort-title">
      <ProgressBar
        value={position}
        max={total}
        label={`Thought ${String(position)} of ${String(total)}`}
      />
      <h1 id="sort-title" className="sort-title" ref={headingRef} tabIndex={-1}>
        Thought {position} of {total}
      </h1>
      <blockquote className="thought">{thought.text}</blockquote>

      <ChoiceGroup
        legend="Can you do anything about this?"
        options={INFLUENCE}
        value={thought.influence}
        onChange={(influence) => {
          const changesQuestion = second !== null && secondQuestionFor(influence) !== second;
          answer(changesQuestion ? { influence, timing: null, intensity: null } : { influence });
        }}
      />
      {second === 'timing' && (
        <ChoiceGroup
          legend="When does it need attention?"
          options={TIMING}
          value={thought.timing}
          onChange={(timing) => {
            answer({ timing });
          }}
        />
      )}
      {second === 'intensity' && (
        <ChoiceGroup
          legend="How strong is the feeling right now?"
          options={INTENSITY}
          value={thought.intensity}
          onChange={(intensity) => {
            answer({ intensity });
          }}
        />
      )}

      {/* Mounted before it has words, so the suggestion is announced when it appears (A11Y-5). */}
      <p className="visually-hidden" role="status">
        {status}
      </p>

      {chosen && (
        <section
          ref={panelRef}
          className={`suggestion filled outcome-${chosen}`}
          aria-labelledby="chosen-title"
        >
          <h2 id="chosen-title" tabIndex={-1}>
            You chose: {OUTCOMES[chosen].label}
          </h2>
          <p className="suggestion-what">{OUTCOMES[chosen].description}</p>
          {thought.respondedAt !== null && <p className="suggestion-why">Done for now.</p>}
          <div className="actions">
            <button type="button" className="btn dark-on-fill" onClick={onContinue}>
              Continue
            </button>
            <button
              type="button"
              className="btn on-fill"
              onClick={() => {
                if (suggestion) show('suggestion', 'suggestion-title');
                else show('other', 'other-title');
              }}
            >
              Change
            </button>
          </div>
        </section>
      )}

      {!chosen && suggestion && panel === 'suggestion' && (
        <section
          ref={panelRef}
          key={suggestion.outcome}
          className={`suggestion filled suggestion-pop outcome-${suggestion.outcome}`}
          aria-labelledby="suggestion-title"
        >
          <div className="suggestion-head">
            <Companion mood={SUGGESTION_MOOD[suggestion.outcome]} size={56} halo={false} />
            <h2 id="suggestion-title" tabIndex={-1}>
              Try: {OUTCOMES[suggestion.outcome].label}
            </h2>
          </div>
          <p className="suggestion-what">{OUTCOMES[suggestion.outcome].description}</p>
          <p className="suggestion-why">{suggestion.reason}</p>
          <div className="actions">
            <button
              type="button"
              className="btn dark-on-fill"
              onClick={() => {
                onChoose(suggestion.outcome, true);
              }}
            >
              {OUTCOMES[suggestion.outcome].action}
            </button>
            <button
              type="button"
              className="btn on-fill"
              onClick={() => {
                show('other', 'other-title');
              }}
            >
              Choose another way
            </button>
          </div>
        </section>
      )}

      {!chosen && panel === 'other' && (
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
        </section>
      )}

      {onBack && (
        <button type="button" className="btn link" onClick={onBack}>
          Back to the previous thought
        </button>
      )}
    </section>
  );
}
