import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useMemo, useState } from 'react';
import type { CheckIn, Thought } from '../../data/db';
import {
  changeOutcome,
  deleteDump,
  getComingUp,
  getHistory,
  type HistoryEntry,
} from '../../data/history';
import type { UnsortedDump } from '../../data/thoughts';
import { entryNeedsSafetyCheck } from '../../domain/safety';
import { describePlannedTime } from '../../domain/plan';
import { OUTCOME_ORDER, OUTCOMES, type Outcome } from '../../domain/routing';
import { matchesQuery, queryWords } from '../../domain/search';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { Companion } from '../../components/Companion';
import { SpeechBubble } from '../../components/SpeechBubble';
import '../../styles/utility.css';

interface Props {
  onSort: (entry: UnsortedDump) => void;
  onOpenData: () => void;
  /** Back to writing. History is otherwise a dead end for a first-timer (UX-10). */
  onPutDown?: () => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

/** What the person did when they came back to a plan (PRD R17), in the details line. */
const CHECK_IN_DETAILS: Record<CheckIn, string> = {
  done: 'Came back to it: done',
  rested: 'Came back to it: let it rest',
};

function thoughtTexts(t: Thought): string[] {
  return [t.text, t.step ?? '', t.feeling ?? '', t.outcome ? OUTCOMES[t.outcome].label : ''];
}

/** The first few words, so two entries made in the same minute still have different names. */
export function snippet(text: string, words = 5): string {
  const all = text.trim().split(/\s+/).filter(Boolean);
  const start = all.slice(0, words).join(' ');
  return all.length > words ? `${start}…` : start;
}

/** Moves focus to an element by id once it is on screen (after a confirm panel opens or closes). */
function focusById(id: string) {
  requestAnimationFrame(() => {
    document.getElementById(id)?.focus();
  });
}

/** A plain, searchable record of what was put down (spec M4). No feed, no counts of unfinished things. */
export function HistoryScreen({ onSort, onOpenData, onPutDown }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const searchId = useId();
  const [query, setQuery] = useState('');
  // One status line for the whole screen, mounted before it has anything to say (WCAG 4.1.3).
  const [announcement, setAnnouncement] = useState('');
  const now = useMemo(() => new Date(), []);
  const history = useLiveQuery(getHistory, []);
  const comingUp = useLiveQuery(() => getComingUp(now), [now]);

  const words = queryWords(query);
  const entries =
    history?.filter((e) =>
      matchesQuery([e.dump.text, ...e.thoughts.flatMap(thoughtTexts)], words),
    ) ?? [];
  const plans = comingUp?.filter((t) => matchesQuery(thoughtTexts(t), words)) ?? [];

  // After a delete, focus goes to the next entry (or the one before), never to the page body.
  const afterDelete = (dumpId: number) => {
    const at = entries.findIndex((e) => e.dump.id === dumpId);
    const next = entries[at + 1] ?? entries[at - 1];
    focusById(next ? `entry-${String(next.dump.id)}` : 'everything-title');
    setAnnouncement('Deleted.');
  };

  return (
    <section className="screen history" aria-labelledby="history-title">
      <div className="history-top">
        <h1 id="history-title" ref={headingRef} tabIndex={-1}>
          History
        </h1>
        <div className="history-top-actions">
          {onPutDown && (
            <button type="button" className="btn small primary" onClick={onPutDown}>
              Put something down
            </button>
          )}
          <button
            type="button"
            className="btn small"
            onClick={onOpenData}
            aria-label="Your data: backup, restore, app lock and night mode"
          >
            Your data
          </button>
        </div>
      </div>
      <p className="visually-hidden" role="status">
        {announcement}
      </p>
      <label htmlFor={searchId} className="field-label">
        Search your thoughts
      </label>
      <div className="search-field">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          id={searchId}
          className="text-input"
          type="search"
          value={query}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
      </div>

      {plans.length > 0 && (
        <section aria-labelledby="coming-up-title" className="coming-up">
          <h2 id="coming-up-title">Coming up</h2>
          <ul className="plain-list">
            {plans.map((t) => (
              <li key={t.id} className="row-item">
                <span className="when time-chip">
                  {describePlannedTime(t.plannedFor ?? 0, now)}
                </span>
                <span>{t.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="everything-title" className="group">
        <h2 id="everything-title" tabIndex={-1}>
          Everything
        </h2>
        {history === undefined ? (
          <p className="hint">Loading…</p>
        ) : history.length === 0 ? (
          <div className="history-empty">
            <Companion mood="idle" size={72} />
            <SpeechBubble>
              <p>Nothing here yet. What you put down will show up here.</p>
            </SpeechBubble>
          </div>
        ) : entries.length === 0 ? (
          <p className="hint" role="status">
            Nothing matches &ldquo;{query.trim()}&rdquo;.
          </p>
        ) : (
          <ul className="plain-list">
            {entries.map((entry) => (
              <Entry
                key={entry.dump.id}
                entry={entry}
                now={now}
                onSort={onSort}
                onDeleted={afterDelete}
                onAnnounce={setAnnouncement}
              />
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function Entry({
  entry,
  now,
  onSort,
  onDeleted,
  onAnnounce,
}: {
  entry: HistoryEntry;
  now: Date;
  onSort: (entry: UnsortedDump) => void;
  onDeleted: (dumpId: number) => void;
  onAnnounce: (text: string) => void;
}) {
  const { dump, thoughts } = entry;
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = dateFormat.format(dump.createdAt);
  const titleId = `entry-${String(dump.id)}`;
  const deleteId = `entry-${String(dump.id)}-delete`;
  const keepId = `entry-${String(dump.id)}-keep`;

  return (
    <li className="entry" aria-labelledby={titleId}>
      <h3 id={titleId} className="entry-date" tabIndex={-1}>
        {when}
      </h3>
      {thoughts.length === 0 ? (
        <p className="entry-text">{dump.text}</p>
      ) : (
        <ol className="entry-thoughts">
          {thoughts.map((t) => (
            <ThoughtRow key={t.id} thought={t} now={now} onAnnounce={onAnnounce} />
          ))}
        </ol>
      )}
      {dump.lighter === true && <p className="lighter-chip">Felt lighter afterwards.</p>}
      {dump.lighter === false && <p className="lighter-chip">Not lighter that time.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {confirming ? (
        <div className="confirm confirm-panel" role="group" aria-label="Confirm delete">
          <p>Delete this? It can&rsquo;t be undone.</p>
          <div className="actions">
            <button
              id={keepId}
              type="button"
              className="btn"
              onClick={() => {
                setConfirming(false);
                focusById(deleteId);
              }}
            >
              Keep it
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                deleteDump(dump.id)
                  .then(() => {
                    onDeleted(dump.id);
                  })
                  .catch(() => {
                    setError('Couldn’t delete that. Please try again.');
                  });
              }}
            >
              Delete
            </button>
          </div>
        </div>
      ) : (
        <div className="entry-actions">
          {dump.status === 'unsorted' && (
            <button
              type="button"
              className="btn small"
              onClick={() => {
                onSort({
                  dumpId: dump.id,
                  separated: thoughts.length > 0,
                  needsSafetyCheck: entryNeedsSafetyCheck(dump, thoughts),
                });
              }}
            >
              Sort this
            </button>
          )}
          <button
            id={deleteId}
            type="button"
            className="btn small link"
            aria-label={`Delete the entry from ${when}: “${snippet(dump.text)}”`}
            onClick={() => {
              setConfirming(true);
              // The safe choice gets focus first.
              focusById(keepId);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </li>
  );
}

function ThoughtRow({
  thought,
  now,
  onAnnounce,
}: {
  thought: Thought;
  now: Date;
  onAnnounce: (text: string) => void;
}) {
  const selectId = useId();
  const labelId = `${selectId}-label`;
  const textId = `${selectId}-text`;
  const details: string[] = [];
  if (thought.step) details.push(`Step: ${thought.step}${thought.stepDone ? ' (done)' : ''}`);
  if (thought.outcome === 'plan' && thought.plannedFor !== null)
    details.push(`Planned: ${describePlannedTime(thought.plannedFor, now)}`);
  if (thought.checkIn) details.push(CHECK_IN_DETAILS[thought.checkIn]);
  if (thought.feeling) details.push(`Felt ${thought.feeling}`);
  if (thought.breathed) details.push('Breathed for a minute');
  if (thought.grounded) details.push('Grounded with 5-4-3-2-1');

  return (
    <li className="thought-row">
      <p id={textId}>{thought.text}</p>
      {details.length > 0 && <p className="hint">{details.join(' · ')}</p>}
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
    </li>
  );
}
