import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useMemo, useState } from 'react';
import { Chevron } from '../../components/Chevron';
import { HoldHint, TouchCompanion } from '../../components/TouchCompanion';
import type { CheckIn, Thought } from '../../data/db';
import {
  changeOutcome,
  deleteDump,
  getComingUp,
  getHistory,
  type HistoryEntry,
} from '../../data/history';
import type { UnsortedDump } from '../../data/thoughts';
import { describePlannedTime } from '../../domain/plan';
import { OUTCOME_ORDER, OUTCOMES, type Outcome } from '../../domain/routing';
import { entryNeedsSafetyCheck } from '../../domain/safety';
import { matchesQuery, queryWords } from '../../domain/search';
import { useScreenStart } from '../../lib/useScreenStart';
import { groupByDay } from './days';
import '../../styles/utility.css';
import '../../styles/history.css';

interface Props {
  onSort: (entry: UnsortedDump) => void;
  onOpenData: () => void;
  /** Back to writing. History is otherwise a dead end for a first-timer (UX-10). */
  onPutDown?: () => void;
}

/** With fewer entries than this, looking is quicker than searching. */
const SEARCH_FROM = 5;

/** For names that must tell entries apart; on screen the day and the time are enough. */
const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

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

/** A plain record of what was put down, by day (spec M4, U9). No feed, no counts of unfinished things. */
export function HistoryScreen({ onSort, onOpenData, onPutDown }: Props) {
  const headingRef = useScreenStart();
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
  const empty = history?.length === 0;
  // Stays while a search is on, even if deleting leaves fewer entries than it needs to appear.
  const searchable = history !== undefined && (history.length >= SEARCH_FROM || query !== '');

  // After a delete, focus goes to the next entry (or the one before), never to the page body.
  const afterDelete = (dumpId: number) => {
    const at = entries.findIndex((e) => e.dump.id === dumpId);
    const next = entries[at + 1] ?? entries[at - 1];
    focusById(next ? `entry-${String(next.dump.id)}` : 'history-title');
    setAnnouncement('Deleted.');
  };

  const putDown = onPutDown && (
    <button
      type="button"
      className={empty ? 'btn primary' : 'btn small primary'}
      onClick={onPutDown}
    >
      Put something down
    </button>
  );

  return (
    <section className="screen history" aria-labelledby="history-title">
      <div className="history-top">
        <h1 id="history-title" ref={headingRef} tabIndex={-1}>
          History
        </h1>
        <div className={empty ? 'history-top-actions' : 'history-top-actions wide'}>
          {!empty && putDown}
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
      {searchable && (
        <div className="search-field">
          <label htmlFor={searchId} className="visually-hidden">
            Search your thoughts
          </label>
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
            placeholder="Search your thoughts"
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
        </div>
      )}

      {plans.length > 0 && (
        <section aria-labelledby="coming-up-title" className="day">
          <h2 id="coming-up-title">Coming up</h2>
          <ul className="entry-card plans">
            {plans.map((t) => (
              <li key={t.id} className="thought-item outcome-plan">
                <p className="thought-text">{t.text}</p>
                <p className="thought-outcome">{describePlannedTime(t.plannedFor ?? 0, now)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {history === undefined ? (
        <p className="hint">Loading…</p>
      ) : empty ? (
        <div className="history-empty">
          <TouchCompanion mood="idle" size={96} hold describedBy="hold-hint" />
          <HoldHint id="hold-hint" />
          <p>Nothing here yet. What you put down will show up here.</p>
          {putDown}
        </div>
      ) : entries.length === 0 ? (
        <p className="hint" role="status">
          Nothing matches &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        groupByDay(entries, (e) => e.dump.createdAt, now).map((day) => (
          <div key={day.label} className="day">
            <h2>{day.label}</h2>
            <ul className="day-entries">
              {day.items.map((entry) => (
                <Entry
                  key={entry.dump.id}
                  entry={entry}
                  now={now}
                  words={words}
                  onSort={onSort}
                  onDeleted={afterDelete}
                  onAnnounce={setAnnouncement}
                />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

/** One entry: its thoughts as rows that open, and what can be done with the whole of it. */
function Entry({
  entry,
  now,
  words,
  onSort,
  onDeleted,
  onAnnounce,
}: {
  entry: HistoryEntry;
  now: Date;
  words: readonly string[];
  onSort: (entry: UnsortedDump) => void;
  onDeleted: (dumpId: number) => void;
  onAnnounce: (text: string) => void;
}) {
  const { dump, thoughts } = entry;
  const [toggled, setToggled] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = dateFormat.format(dump.createdAt);
  const titleId = `entry-${String(dump.id)}`;
  const deleteId = `entry-${String(dump.id)}-delete`;
  const keepId = `entry-${String(dump.id)}-keep`;

  // Not separated yet: the entry itself is the one row.
  const rows: { text: string; thought: Thought | null }[] = thoughts.length
    ? thoughts.map((thought) => ({ text: thought.text, thought }))
    : [{ text: dump.text, thought: null }];
  // A search that only matches the details opens them, so it is clear what was found.
  const isOpen = (i: number) => toggled.get(i) ?? foundInDetails(rows[i]?.thought ?? null, words);
  const anyOpen = rows.some((_, i) => isOpen(i));

  return (
    <li className="entry-card" aria-labelledby={titleId}>
      <div className="entry-head">
        <h3 id={titleId} tabIndex={-1}>
          {timeFormat.format(dump.createdAt)}
        </h3>
        {dump.lighter === true && <p>Felt lighter afterwards.</p>}
        {dump.lighter === false && <p>Not lighter that time.</p>}
      </div>
      <ol className="thought-list">
        {rows.map(({ text, thought }, i) => (
          <ThoughtItem
            key={thought?.id ?? 'entry'}
            text={text}
            thought={thought}
            now={now}
            open={isOpen(i)}
            onToggle={() => {
              setToggled(new Map(toggled).set(i, !isOpen(i)));
            }}
            onAnnounce={onAnnounce}
          />
        ))}
      </ol>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {confirming ? (
        <div className="confirm confirm-panel" role="group" aria-label="Confirm delete">
          <p>
            {thoughts.length > 1
              ? 'Delete this entry and all its thoughts? It can’t be undone.'
              : 'Delete this? It can’t be undone.'}
          </p>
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
        (dump.status === 'unsorted' || anyOpen) && (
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
            {anyOpen && (
              <button
                id={deleteId}
                type="button"
                className="btn small link"
                aria-label={`Delete this entry from ${when}: “${snippet(dump.text)}”`}
                onClick={() => {
                  setConfirming(true);
                  // The safe choice gets focus first.
                  focusById(keepId);
                }}
              >
                Delete this entry
              </button>
            )}
          </div>
        )
      )}
    </li>
  );
}

/** True when a search matches a thought's step or feeling, but nothing its closed row shows. */
function foundInDetails(thought: Thought | null, words: readonly string[]): boolean {
  if (!thought || words.length === 0) return false;
  const details = [thought.step ?? '', thought.feeling ?? ''];
  const shown = [thought.text, thought.outcome ? OUTCOMES[thought.outcome].label : ''];
  return matchesQuery([...shown, ...details], words) && !matchesQuery(shown, words);
}

function describeDetails(thought: Thought, now: Date): string[] {
  const details: string[] = [];
  if (thought.step) details.push(`Step: ${thought.step}${thought.stepDone ? ' (done)' : ''}`);
  if (thought.outcome === 'plan' && thought.plannedFor !== null)
    details.push(`Planned: ${describePlannedTime(thought.plannedFor, now)}`);
  if (thought.checkIn) details.push(CHECK_IN_DETAILS[thought.checkIn]);
  if (thought.feeling) details.push(`Felt ${thought.feeling}`);
  if (thought.breathed) details.push('Breathed for a minute');
  if (thought.grounded) details.push('Grounded with 5-4-3-2-1');
  return details;
}

/** A thought as a compact row: a bar in its outcome's colour, its words, and the outcome's name. */
function ThoughtItem({
  text,
  thought,
  now,
  open,
  onToggle,
  onAnnounce,
}: {
  text: string;
  /** Null for an entry that was saved without being separated. */
  thought: Thought | null;
  now: Date;
  open: boolean;
  onToggle: () => void;
  onAnnounce: (text: string) => void;
}) {
  const id = useId();
  const outcome = thought?.outcome ?? null;

  return (
    <li className={outcome ? `thought-item outcome-${outcome}` : 'thought-item'}>
      <button
        type="button"
        className="thought-toggle"
        aria-expanded={open}
        aria-controls={open && thought ? `${id}-details` : undefined}
        onClick={onToggle}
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
      {open && thought && (
        <div id={`${id}-details`} className="thought-details">
          <ThoughtDetails
            thought={thought}
            now={now}
            textId={`${id}-text`}
            onAnnounce={onAnnounce}
          />
        </div>
      )}
    </li>
  );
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
