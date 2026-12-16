import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useMemo, useState } from 'react';
import type { Thought } from '../../data/db';
import {
  changeOutcome,
  deleteDump,
  getComingUp,
  getHistory,
  type HistoryEntry,
} from '../../data/history';
import { describePlannedTime } from '../../domain/plan';
import { OUTCOME_ORDER, OUTCOMES, type Outcome } from '../../domain/routing';
import { matchesQuery, queryWords } from '../../domain/search';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { Companion } from '../../components/Companion';
import { SpeechBubble } from '../../components/SpeechBubble';
import '../../styles/utility.css';

interface Props {
  onSort: (dumpId: number, separated: boolean) => void;
  onOpenData: () => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

function thoughtTexts(t: Thought): string[] {
  return [t.text, t.step ?? '', t.feeling ?? '', t.outcome ? OUTCOMES[t.outcome].label : ''];
}

/** A plain, searchable record of what was put down (spec M4). No feed, no counts of unfinished things. */
export function HistoryScreen({ onSort, onOpenData }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const searchId = useId();
  const [query, setQuery] = useState('');
  const now = useMemo(() => new Date(), []);
  const history = useLiveQuery(getHistory, []);
  const comingUp = useLiveQuery(() => getComingUp(now), [now]);

  const words = queryWords(query);
  const entries =
    history?.filter((e) =>
      matchesQuery([e.dump.text, ...e.thoughts.flatMap(thoughtTexts)], words),
    ) ?? [];
  const plans = comingUp?.filter((t) => matchesQuery(thoughtTexts(t), words)) ?? [];

  return (
    <section className="screen history" aria-labelledby="history-title">
      <h1 id="history-title" ref={headingRef} tabIndex={-1}>
        History
      </h1>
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
        <h2 id="everything-title">Everything</h2>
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
              <Entry key={entry.dump.id} entry={entry} now={now} onSort={onSort} />
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn link" onClick={onOpenData}>
        Your data: backup, restore and night mode
      </button>
    </section>
  );
}

function Entry({
  entry,
  now,
  onSort,
}: {
  entry: HistoryEntry;
  now: Date;
  onSort: (dumpId: number, separated: boolean) => void;
}) {
  const { dump, thoughts } = entry;
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = dateFormat.format(dump.createdAt);
  const titleId = `entry-${String(dump.id)}`;

  return (
    <li className="entry" aria-labelledby={titleId}>
      <h3 id={titleId} className="entry-date">
        {when}
      </h3>
      {thoughts.length === 0 ? (
        <p className="entry-text">{dump.text}</p>
      ) : (
        <ol className="entry-thoughts">
          {thoughts.map((t) => (
            <ThoughtRow key={t.id} thought={t} now={now} />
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
              type="button"
              className="btn"
              onClick={() => {
                setConfirming(false);
              }}
            >
              Keep it
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                deleteDump(dump.id).catch(() => {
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
                onSort(dump.id, thoughts.length > 0);
              }}
            >
              Sort this
            </button>
          )}
          <button
            type="button"
            className="btn small link"
            aria-label={`Delete from ${when}`}
            onClick={() => {
              setConfirming(true);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </li>
  );
}

function ThoughtRow({ thought, now }: { thought: Thought; now: Date }) {
  const selectId = useId();
  const details: string[] = [];
  if (thought.step) details.push(`Step: ${thought.step}${thought.stepDone ? ' (done)' : ''}`);
  if (thought.plannedFor !== null)
    details.push(`Planned: ${describePlannedTime(thought.plannedFor, now)}`);
  if (thought.feeling) details.push(`Felt ${thought.feeling}`);
  if (thought.breathed) details.push('Breathed for a minute');

  return (
    <li className="thought-row">
      <p>{thought.text}</p>
      {details.length > 0 && <p className="hint">{details.join(' · ')}</p>}
      <div className="way-out">
        <label htmlFor={selectId}>Way out</label>
        <select
          id={selectId}
          className={thought.outcome ? `outcome-${thought.outcome}` : undefined}
          value={thought.outcome ?? ''}
          onChange={(e) => {
            if (thought.id === undefined || !e.target.value) return;
            void changeOutcome(thought.id, e.target.value as Outcome);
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
