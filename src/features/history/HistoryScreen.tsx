import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useMemo, useState } from 'react';
import { Chevron } from '../../components/Chevron';
import { HoldHint, TouchCompanion } from '../../components/TouchCompanion';
import type { Thought } from '../../data/db';
import {
  deleteDump,
  deleteThought,
  editEntry,
  editThought,
  getComingUp,
  getHistory,
  type HistoryEntry,
} from '../../data/history';
import type { UnsortedDump } from '../../data/thoughts';
import { describePlannedTime } from '../../domain/plan';
import { OUTCOMES } from '../../domain/routing';
import { entryNeedsSafetyCheck, needsSafetyCheck } from '../../domain/safety';
import { matchesQuery, queryWords } from '../../domain/search';
import { useScreenStart } from '../../lib/useScreenStart';
import { groupByDay } from './days';
import { ThoughtItem, thoughtRowId } from './ThoughtItem';
import { snippet } from './snippet';
import { UnfinishedEdits } from './unfinishedEdits';
import '../../styles/utility.css';
import '../../styles/history.css';
import '../../styles/lookback.css';

interface Props {
  onSort: (entry: UnsortedDump) => void;
  onOpenData: () => void;
  /** The last seven days, in words (PRD R25). */
  onLookBack?: () => void;
  /** Words changed here now call for the question about suicide and self-harm (H-10). */
  onSafetyQuestion?: ((dumpId: number) => void) | undefined;
  /** Back to writing. History is otherwise a dead end for a first-timer (UX-10). */
  onPutDown?: () => void;
}

/** With fewer entries than this, looking is quicker than searching. */
const SEARCH_FROM = 5;
/** With fewer than this there is nothing to look back on yet. */
const LOOK_BACK_FROM = 3;

/** For names that must tell entries apart; on screen the day and the time are enough. */
const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function thoughtTexts(t: Thought): string[] {
  return [t.text, t.step ?? '', t.feeling ?? '', t.outcome ? OUTCOMES[t.outcome].label : ''];
}

/** Moves focus to an element by id once it is on screen (after a confirm panel opens or closes). */
function focusById(id: string) {
  requestAnimationFrame(() => {
    document.getElementById(id)?.focus();
  });
}

/** A plain record of what was put down, by day (spec M4, U9). No feed, no counts of unfinished things. */
export function HistoryScreen({
  onSort,
  onOpenData,
  onLookBack,
  onSafetyQuestion,
  onPutDown,
}: Props) {
  const headingRef = useScreenStart();
  const searchId = useId();
  const [query, setQuery] = useState('');
  // One status line for the whole screen, mounted before it has anything to say (WCAG 4.1.3).
  const [announcement, setAnnouncement] = useState('');
  const now = useMemo(() => new Date(), []);
  const stored = useLiveQuery(getHistory, []);
  // Corrections left unfinished earlier. Read once, before any row shows, so each opens with its own.
  const [unfinished, setUnfinished] = useState<UnfinishedEdits | null>(null);
  useEffect(() => {
    let cancelled = false;
    void UnfinishedEdits.load().then((edits) => {
      if (!cancelled) setUnfinished(edits);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const history = unfinished === null ? undefined : stored;
  // Entries changed during this search stay in view, even when they no longer match: the row
  // someone is working on never disappears from under them (WCAG 2.4.3).
  const [kept, setKept] = useState<ReadonlySet<number>>(new Set());
  const comingUp = useLiveQuery(() => getComingUp(now), [now]);

  const words = queryWords(query);
  const entries =
    history?.filter(
      (e) =>
        kept.has(e.dump.id) ||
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
            aria-label="Settings: backup, app lock, appearance and your companion"
          >
            Settings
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
              setKept(new Set());
            }}
          />
        </div>
      )}

      {/* Out of the way of a search. */}
      {onLookBack && words.length === 0 && (history?.length ?? 0) >= LOOK_BACK_FROM && (
        <button type="button" className="look-back-link" onClick={onLookBack}>
          <span>Look back at your week</span>
          <Chevron />
        </button>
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
                  unfinished={unfinished}
                  onChanging={() => {
                    setKept(new Set(kept).add(entry.dump.id));
                  }}
                  onSort={onSort}
                  onDeleted={afterDelete}
                  onAnnounce={setAnnouncement}
                  onSafetyQuestion={onSafetyQuestion}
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
  unfinished,
  onChanging,
  onSort,
  onDeleted,
  onAnnounce,
  onSafetyQuestion,
}: {
  entry: HistoryEntry;
  now: Date;
  words: readonly string[];
  unfinished: UnfinishedEdits | null;
  /** Said before something in this entry changes. */
  onChanging: () => void;
  onSort: (entry: UnsortedDump) => void;
  onDeleted: (dumpId: number) => void;
  onAnnounce: (text: string) => void;
  onSafetyQuestion: ((dumpId: number) => void) | undefined;
}) {
  const { dump, thoughts } = entry;
  // By thought, not by place: deleting one never opens or closes another.
  // One with an unfinished correction starts open, so closing the editor leaves its buttons there.
  const [restored] = useState(() =>
    (thoughts.length ? thoughts.map((t) => t.id ?? null) : [null])
      .filter((id) => unfinished?.get(dump.id, id) != null)
      .map((id) => id ?? 0),
  );
  const [toggled, setToggled] = useState<ReadonlyMap<number, boolean>>(
    () => new Map(restored.map((id) => [id, true])),
  );
  const [editing, setEditing] = useState<ReadonlySet<number>>(() => new Set(restored));
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = dateFormat.format(dump.createdAt);
  const titleId = `entry-${String(dump.id)}`;
  const deleteId = `entry-${String(dump.id)}-delete`;
  const keepId = `entry-${String(dump.id)}-keep`;
  // Where a thought can be deleted on its own, this one says that it takes them all.
  const deleteLabel = thoughts.length > 1 ? 'Delete the whole entry' : 'Delete this entry';

  // Not separated yet: the entry itself is the one row.
  const rows: { text: string; thought: Thought | null }[] = thoughts.length
    ? thoughts.map((thought) => ({ text: thought.text, thought }))
    : [{ text: dump.text, thought: null }];
  // A search that only matches the details opens them, so it is clear what was found.
  const isOpen = (thought: Thought | null) =>
    toggled.get(thought?.id ?? 0) ?? foundInDetails(thought, words);
  const anyOpen = rows.some(({ thought }) => isOpen(thought));

  // Sorting starts from the saved words, so a correction is saved or cancelled first.
  const beingEdited = rows.some(({ thought }) => editing.has(thought?.id ?? 0));
  const canSort = dump.status === 'unsorted' && !beingEdited;

  const saveWords = async (thought: Thought | null, text: string) => {
    onChanging();
    // Stays open, even if it was the search that had opened it.
    setToggled(new Map(toggled).set(thought?.id ?? 0, true));
    if (thought?.id === undefined) await editEntry(dump.id, text);
    else await editThought(thought.id, text);
    unfinished?.drop(dump.id, thought?.id ?? null);
    onAnnounce('Saved.');
    // Words typed here get the same question as words put down (H-10). They are saved first.
    if (needsSafetyCheck(text)) onSafetyQuestion?.(dump.id);
  };
  const remove = async (thought: Thought) => {
    if (thought.id === undefined) return;
    onChanging();
    await deleteThought(thought.id);
    const at = thoughts.findIndex((t) => t.id === thought.id);
    const next = thoughts[at + 1] ?? thoughts[at - 1];
    onAnnounce('Thought deleted.');
    focusById(next ? thoughtRowId(next) : titleId);
  };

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
        {rows.map(({ text, thought }) => (
          <ThoughtItem
            key={thought?.id ?? 'entry'}
            text={text}
            thought={thought}
            now={now}
            open={isOpen(thought)}
            onToggle={() => {
              setToggled(new Map(toggled).set(thought?.id ?? 0, !isOpen(thought)));
            }}
            onSaveWords={(words) => saveWords(thought, words)}
            unfinished={unfinished?.get(dump.id, thought?.id ?? null) ?? null}
            onEditing={(on) => {
              const next = new Set(editing);
              if (on) next.add(thought?.id ?? 0);
              else next.delete(thought?.id ?? 0);
              setEditing(next);
            }}
            onDraft={(text) => {
              const thoughtId = thought?.id ?? null;
              if (text === null) unfinished?.drop(dump.id, thoughtId);
              else unfinished?.keep({ dumpId: dump.id, thoughtId, text });
            }}
            {...(thought && thoughts.length > 1 ? { onDelete: () => remove(thought) } : {})}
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
              ? 'Delete the whole entry, with all its thoughts? It can’t be undone.'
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
        (canSort || anyOpen) && (
          <div className="entry-actions">
            {canSort && (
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
                aria-label={`${deleteLabel} from ${when}: “${snippet(dump.text)}”`}
                onClick={() => {
                  setConfirming(true);
                  // The safe choice gets focus first.
                  focusById(keepId);
                }}
              >
                {deleteLabel}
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
