import { useId, useRef, useState } from 'react';
import { Chevron } from '../../components/Chevron';
import { describedByError, FieldError } from '../../components/FieldError';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import type { CheckIn, Thought } from '../../data/db';
import { changeOutcome } from '../../data/history';
import { MAX_DUMP_LENGTH, validateDumpText } from '../../domain/dump';
import { describePlannedTime } from '../../domain/plan';
import { OUTCOME_ORDER, OUTCOMES, type Outcome } from '../../domain/routing';
import { stepBelongsTo } from '../../domain/step';
import { useTapWait } from '../../lib/useScreenStart';
import { snippet } from './snippet';

/** The id of a thought's row, so focus can go to the next one after a delete. */
export const thoughtRowId = (thought: Pick<Thought, 'id'>) => `thought-${String(thought.id)}`;

/** What the person did when they came back to a plan (PRD R17), in the details line. */
const CHECK_IN_DETAILS: Record<CheckIn, string> = {
  done: 'Came back to it: done',
  rested: 'Came back to it: let it rest',
};

/** What the words in `step` are: the way out they were written for, not the one it has now. */
function describeStep(step: string, thought: Thought): string {
  const belongsTo = stepBelongsTo(thought);
  // Typed, but never saved with its button: not something they said they would do.
  if (thought.respondedAt === null && belongsTo !== 'release') return `Began to write: ${step}`;
  switch (belongsTo) {
    case 'plan':
      return `Start with: ${step}`;
    case 'release':
      return `You’d tell a friend: ${step}`;
    default:
      return `Step: ${step}${thought.stepDone ? ' (done)' : ''}`;
  }
}

function describeDetails(thought: Thought, now: Date): string[] {
  const details: string[] = [];
  if (thought.step) details.push(describeStep(thought.step, thought));
  if (thought.outcome === 'plan' && thought.plannedFor !== null)
    details.push(`Planned: ${describePlannedTime(thought.plannedFor, now)}`);
  if (thought.checkIn) details.push(CHECK_IN_DETAILS[thought.checkIn]);
  if (thought.feeling) details.push(`Felt ${thought.feeling}`);
  if (thought.breathed) details.push('Breathed for a minute');
  if (thought.grounded) details.push('Grounded with 5-4-3-2-1');
  return details;
}

interface ItemProps {
  text: string;
  /** Null for an entry that was saved without being separated. */
  thought: Thought | null;
  now: Date;
  open: boolean;
  onToggle: () => void;
  onSaveWords: (text: string) => Promise<void>;
  /** A correction left unfinished earlier: the row opens with it, as it was (H-08). */
  unfinished: string | null;
  /** Its words are being corrected, or no longer. */
  onEditing: (editing: boolean) => void;
  /** Every change to a correction, so none is lost; null once it is cancelled. */
  onDraft: (text: string | null) => void;
  /** Only where the entry has other thoughts: the last one goes with "Delete this entry". */
  onDelete?: () => Promise<void>;
  onAnnounce: (text: string) => void;
}

/**
 * A thought as a compact row: a bar in its outcome's colour, its words, and the outcome's name.
 * Open, its words can be corrected and it can be deleted on its own (PRD R24).
 */
export function ThoughtItem({
  text,
  thought,
  now,
  open,
  onToggle,
  onSaveWords,
  unfinished,
  onEditing,
  onDraft,
  onDelete,
  onAnnounce,
}: ItemProps) {
  const id = useId();
  const outcome = thought?.outcome ?? null;
  const [mode, setMode] = useState<'reading' | 'editing' | 'deleting'>(
    unfinished === null ? 'reading' : 'editing',
  );
  // Only for the editor that opens with the screen; the next one starts from the saved words.
  const [restored, setRestored] = useState(unfinished);
  const editRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const focusAfterRender = useFocusAfterRender();
  // Half a double tap never presses what has just appeared under the finger, Delete least of all.
  useTapWait(`${mode} ${String(open)}`);

  const done = () => {
    setRestored(null);
    setMode('reading');
    onEditing(false);
    focusAfterRender(editRef);
  };

  return (
    <li className={outcome ? `thought-item outcome-${outcome}` : 'thought-item'}>
      {mode === 'editing' ? (
        <WordsEditor
          text={text}
          restored={restored}
          onSave={onSaveWords}
          onDraft={onDraft}
          onDone={done}
        />
      ) : (
        <button
          id={thought ? thoughtRowId(thought) : undefined}
          type="button"
          className="thought-toggle"
          aria-expanded={open}
          aria-controls={open ? `${id}-details` : undefined}
          onClick={() => {
            setMode('reading');
            onToggle();
          }}
        >
          <span className="thought-toggle-words">
            <span id={`${id}-text`} className="thought-text">
              {text}
            </span>{' '}
            <span className="thought-outcome">
              {outcome ? OUTCOMES[outcome].label : 'Not sorted yet'}
            </span>
          </span>
          <Chevron />
        </button>
      )}
      {open && mode !== 'editing' && (
        <div id={`${id}-details`} className="thought-details">
          {thought && (
            <ThoughtDetails
              thought={thought}
              now={now}
              textId={`${id}-text`}
              onAnnounce={onAnnounce}
            />
          )}
          {mode === 'deleting' && onDelete ? (
            <DeleteThought
              text={text}
              onDelete={onDelete}
              onKeep={() => {
                setMode('reading');
                focusAfterRender(deleteRef);
              }}
            />
          ) : (
            <div className="thought-actions">
              <button
                ref={editRef}
                type="button"
                className="btn small"
                aria-label={`Edit words: “${snippet(text)}”`}
                onClick={() => {
                  setMode('editing');
                  onEditing(true);
                }}
              >
                Edit words
              </button>
              {onDelete && (
                <button
                  ref={deleteRef}
                  type="button"
                  className="btn small link"
                  aria-label={`Delete this thought: “${snippet(text)}”`}
                  onClick={() => {
                    setMode('deleting');
                  }}
                >
                  Delete this thought
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

const TOO_LONG = `That’s longer than one thought can hold. Up to ${MAX_DUMP_LENGTH.toLocaleString()} characters, please.`;

/** The thought's own words in a box, in place of its row, with nothing else to decide. */
function WordsEditor({
  text,
  restored,
  onSave,
  onDraft,
  onDone,
}: {
  text: string;
  restored: string | null;
  onSave: (text: string) => Promise<void>;
  onDraft: (text: string | null) => void;
  onDone: () => void;
}) {
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const [words, setWords] = useState(restored ?? text);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const check = validateDumpText(words);
  const problem = !check.ok && check.reason === 'too-long' ? TOO_LONG : error;

  const cancel = () => {
    onDraft(null);
    onDone();
  };

  const save = async () => {
    if (busy.current || !check.ok) return;
    if (check.text === text) {
      cancel();
      return;
    }
    busy.current = true;
    setError(null);
    try {
      await onSave(check.text);
      onDone();
    } catch {
      setError('Couldn’t save that. Your words are still here. Please try again.');
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className="words-editor">
      <label htmlFor={fieldId} className="field-label">
        Edit words
      </label>
      <textarea
        id={fieldId}
        // One that was left open earlier doesn't take focus from the screen's heading.
        ref={restored === null ? openAtEnd : undefined}
        className="text-input"
        rows={3}
        value={words}
        onChange={(e) => {
          setWords(e.target.value);
          onDraft(e.target.value);
        }}
        {...describedByError(errorId, problem)}
      />
      <FieldError id={errorId} message={problem} />
      <div className="thought-actions">
        <button
          type="button"
          className="btn small primary"
          disabled={!check.ok}
          onClick={() => void save()}
        >
          Save
        </button>
        <button type="button" className="btn small link" onClick={cancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Ready to type in as it appears, with the cursor after the last word. */
function openAtEnd(field: HTMLTextAreaElement | null) {
  if (!field) return;
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

function DeleteThought({
  text,
  onDelete,
  onKeep,
}: {
  text: string;
  onDelete: () => Promise<void>;
  onKeep: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="confirm confirm-panel" role="group" aria-label="Confirm delete">
      {/* Names it: its row may have scrolled out of view above. */}
      <p>Delete “{snippet(text)}”? The rest of the entry stays. It can’t be undone.</p>
      <div className="actions">
        {/* The safe choice gets focus first. */}
        <button ref={focusNow} type="button" className="btn" onClick={onKeep}>
          Keep it
        </button>
        <button
          type="button"
          className="btn danger"
          onClick={() => {
            onDelete().catch(() => {
              setError('Couldn’t delete that. Please try again.');
            });
          }}
        >
          Delete
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function focusNow(button: HTMLButtonElement | null) {
  button?.focus();
}

function ThoughtDetails({
  thought,
  now,
  textId,
  onAnnounce,
}: {
  thought: Thought;
  now: Date;
  textId: string;
  onAnnounce: (text: string) => void;
}) {
  const selectId = useId();
  const labelId = `${selectId}-label`;
  const details = describeDetails(thought, now);
  return (
    <>
      {details.length > 0 && (
        <ul className="thought-facts">
          {details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
      <div className="way-out">
        <label id={labelId} htmlFor={selectId}>
          Way out
        </label>
        {/* Named for its thought, so eight selects never all read "Way out" (A11Y-10). */}
        <select
          id={selectId}
          aria-labelledby={`${labelId} ${textId}`}
          className={thought.outcome ? `outcome-${thought.outcome}` : undefined}
          value={thought.outcome ?? ''}
          onChange={(e) => {
            if (thought.id === undefined || !e.target.value) return;
            const outcome = e.target.value as Outcome;
            changeOutcome(thought.id, outcome)
              .then(() => {
                onAnnounce(`Way out changed to ${OUTCOMES[outcome].label}.`);
              })
              .catch(() => {
                onAnnounce('Couldn’t change that. Please try again.');
              });
          }}
        >
          {thought.outcome === null && (
            <option value="" disabled>
              Not chosen yet
            </option>
          )}
          {OUTCOME_ORDER.map((o) => (
            <option key={o} value={o}>
              {OUTCOMES[o].label}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
