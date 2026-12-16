import { useCallback, useEffect, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { Companion, type CompanionMood } from '../../components/Companion';
import { ProgressBar } from '../../components/ProgressBar';
import type { Thought } from '../../data/db';
import {
  chooseOutcome,
  getThoughts,
  saveAnswers,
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
import { useFocusOnMount } from '../../lib/useFocusOnMount';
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
  onSorted: (summary: OutcomeSummary) => void;
}

const firstOpen = (list: readonly Thought[], from = 0) => {
  const after = list.findIndex((t, i) => i >= from && t.outcome === null);
  return after !== -1 ? after : list.findIndex((t) => t.outcome === null);
};

/** One thought at a time, two taps, one suggested way out (spec M2). */
export function SortScreen({ dumpId, onSorted }: Props) {
  const [thoughts, setThoughts] = useState<Thought[] | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [responding, setResponding] = useState<Outcome | null>(null);

  useEffect(() => {
    let cancelled = false;
    getThoughts(dumpId)
      .then((list) => {
        if (cancelled) return;
        const open = firstOpen(list);
        if (list.length > 0 && open === -1) onSorted(summarise(list));
        else {
          setThoughts(list);
          setIndex(Math.max(open, 0));
        }
      })
      .catch(() => {
        if (!cancelled) setError('Couldn’t open your thoughts. Please try again.');
      });
    return () => {
      cancelled = true;
    };
  }, [dumpId, onSorted]);

  const patchLocal = useCallback((id: number, patch: Partial<Thought>) => {
    setThoughts((list) => list?.map((t) => (t.id === id ? { ...t, ...patch } : t)) ?? null);
  }, []);

  if (error) {
    return (
      <section className="screen">
        <p className="error" role="alert">
          {error}
        </p>
      </section>
    );
  }
  const current = thoughts?.[index];
  if (!thoughts || current?.id === undefined)
    return <section className="screen" aria-busy="true" />;

  const answer = (patch: AnswerPatch) => {
    if (current.id === undefined) return;
    patchLocal(current.id, patch);
    saveAnswers(current.id, patch).catch(() => {
      setError('Couldn’t save that answer. Please try again.');
    });
  };

  const choose = async (outcome: Outcome, tookSuggestion: boolean) => {
    if (current.id === undefined) return;
    try {
      await chooseOutcome(current.id, outcome, tookSuggestion);
    } catch {
      setError('Couldn’t save that. Please try again.');
      return;
    }
    setThoughts(thoughts.map((t) => (t.id === current.id ? { ...t, outcome, tookSuggestion } : t)));
    setResponding(outcome);
  };

  // After the response step (or Not now), move to the next thought without a way out.
  const next = () => {
    setResponding(null);
    const nextIndex = firstOpen(thoughts, index + 1);
    if (nextIndex === -1) onSorted(summarise(thoughts));
    else setIndex(nextIndex);
  };

  if (responding) {
    return (
      <RespondStep
        key={`respond-${String(current.id)}`}
        outcome={responding}
        thoughtId={current.id}
        thought={current.text}
        onDone={next}
      />
    );
  }

  return (
    <SortCard
      key={current.id}
      thought={current}
      position={index + 1}
      total={thoughts.length}
      onAnswer={answer}
      onChoose={(o, took) => void choose(o, took)}
      {...(index > 0
        ? {
            onBack: () => {
              setIndex(index - 1);
            },
          }
        : {})}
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
  onBack?: () => void;
}

function SortCard({ thought, position, total, onAnswer, onChoose, onBack }: CardProps) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const [choosingOther, setChoosingOther] = useState(false);
  const answers = toAnswers(thought.influence, thought.timing, thought.intensity);
  const suggestion = answers ? suggestOutcome(answers) : null;
  const second = thought.influence ? secondQuestionFor(thought.influence) : null;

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
          onAnswer(changesQuestion ? { influence, timing: null, intensity: null } : { influence });
        }}
      />
      {second === 'timing' && (
        <ChoiceGroup
          legend="When does it need attention?"
          options={TIMING}
          value={thought.timing}
          onChange={(timing) => {
            onAnswer({ timing });
          }}
        />
      )}
      {second === 'intensity' && (
        <ChoiceGroup
          legend="How strong is the feeling right now?"
          options={INTENSITY}
          value={thought.intensity}
          onChange={(intensity) => {
            onAnswer({ intensity });
          }}
        />
      )}

      {suggestion && !choosingOther && (
        <section
          key={suggestion.outcome}
          className={`suggestion filled suggestion-pop outcome-${suggestion.outcome}`}
          aria-labelledby="suggestion-title"
          aria-live="polite"
        >
          <div className="suggestion-head">
            <Companion mood={SUGGESTION_MOOD[suggestion.outcome]} size={56} halo={false} />
            <h2 id="suggestion-title">Try: {OUTCOMES[suggestion.outcome].label}</h2>
          </div>
          <p className="suggestion-what">{OUTCOMES[suggestion.outcome].description}</p>
          <p className="suggestion-why">{suggestion.reason}</p>
          <div className="actions">
            <button
              type="button"
              className="btn on-fill"
              onClick={() => {
                setChoosingOther(true);
              }}
            >
              Choose another way
            </button>
            <button
              type="button"
              className="btn dark-on-fill"
              onClick={() => {
                onChoose(suggestion.outcome, true);
              }}
            >
              {OUTCOMES[suggestion.outcome].action}
            </button>
          </div>
        </section>
      )}

      {suggestion && choosingOther && (
        <section className="suggestion other rise" aria-labelledby="other-title">
          <h2 id="other-title">Which way out fits?</h2>
          <ul className="outcomes">
            {OUTCOME_ORDER.map((o) => (
              <li key={o}>
                <button
                  type="button"
                  className={`btn outcome outcome-${o}`}
                  onClick={() => {
                    onChoose(o, o === suggestion.outcome);
                  }}
                >
                  <strong>{OUTCOMES[o].label}</strong>
                  <span>{OUTCOMES[o].description}</span>
                </button>
              </li>
            ))}
          </ul>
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
