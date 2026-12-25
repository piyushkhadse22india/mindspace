import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Chevron } from '../../components/Chevron';
import { SpeechBubble } from '../../components/SpeechBubble';
import { TouchCompanion } from '../../components/TouchCompanion';
import { getHistory } from '../../data/history';
import { describeLighter, isQuietWeek, lookBack, type LookBack } from '../../domain/lookBack';
import { useScreenStart } from '../../lib/useScreenStart';
import '../../styles/history.css';
import '../../styles/lookback.css';

/** The small word under each finished thing, and its way out's colour. */
const FINISHED = {
  step: { label: 'A small step', outcome: 'act' },
  plan: { label: 'A plan', outcome: 'plan' },
} as const;

/**
 * What the last seven days held, in words (PRD R25). Opened by choice from History, never offered
 * anywhere else. The companion stays calm whatever the week was like: no praise, no concern (H-26).
 */
export function LookBackScreen({ onBack }: { onBack: () => void }) {
  const headingRef = useScreenStart();
  const now = useMemo(() => new Date(), []);
  const history = useLiveQuery(getHistory, []);
  const week = useMemo(() => history && lookBack(history, now), [history, now]);

  return (
    <section
      className="screen look-back"
      aria-labelledby="look-back-title"
      aria-busy={week === undefined}
    >
      <div className="companion-row">
        <TouchCompanion mood="idle" size={72} />
        <SpeechBubble>
          <h1 id="look-back-title" className="bubble-title" ref={headingRef} tabIndex={-1}>
            Your last seven days
          </h1>
          <p className="hint bubble-hint">{week ? summaryLine(week) : ''}</p>
        </SpeechBubble>
      </div>
      {week && <Week week={week} />}
      <button type="button" className="btn link" onClick={onBack}>
        Back to History
      </button>
    </section>
  );
}

/** What the companion says: the lighter days if there were any, and never that there weren't. */
function summaryLine(week: LookBack): string {
  if (week.lighterOn.length > 0) return describeLighter(week.lighterOn);
  if (isQuietWeek(week)) return 'Not much to look back on this week, and that’s fine.';
  return 'What you did, in your own words.';
}

function Week({ week }: { week: LookBack }) {
  return (
    <>
      {week.finished.length > 0 && (
        <Part title="What you finished">
          <ul className="entry-card plans">
            {week.finished.map((f) => (
              <li
                key={`${f.kind} ${String(f.at)} ${f.words}`}
                className={`thought-item outcome-${FINISHED[f.kind].outcome}`}
              >
                <p className="thought-text">{f.words}</p>
                <p className="thought-outcome">{FINISHED[f.kind].label}</p>
              </li>
            ))}
          </ul>
          {week.moreFinished && <p className="hint">There’s more in History.</p>}
        </Part>
      )}
      {(week.breathed || week.lookedAround || week.letGo) && (
        <Part title="How you looked after yourself">
          <ul className="entry-card plans">
            {week.breathed && <Moment outcome="soothe">You took a minute to breathe.</Moment>}
            {week.lookedAround && (
              <Moment outcome="soothe">You noticed what was around you.</Moment>
            )}
            {week.letGo && <Moment outcome="release">You let something go.</Moment>}
          </ul>
        </Part>
      )}
      {week.quiet.length > 0 && <Quiet thoughts={week.quiet} />}
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="day" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

function Moment({ outcome, children }: { outcome: 'soothe' | 'release'; children: ReactNode }) {
  return (
    <li className={`thought-item outcome-${outcome}`}>
      <p className="thought-text">{children}</p>
    </li>
  );
}

/**
 * What used to come up and hasn't. The words stay closed until asked for: reading an old worry can
 * start it up again, and it is enough to know that something went quiet (H-26).
 */
function Quiet({ thoughts }: { thoughts: readonly string[] }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  return (
    <Part title="What’s been quiet">
      <div className="entry-card quiet">
        <p>
          {thoughts.length === 1
            ? 'Something that kept coming back hasn’t come up this week.'
            : 'Some things that kept coming back haven’t come up this week.'}
        </p>
        <button
          type="button"
          className="quiet-toggle"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <span>{thoughts.length === 1 ? 'Show what it was' : 'Show what they were'}</span>
          <Chevron />
        </button>
        {open && (
          <ul id={listId} className="plans">
            {thoughts.map((t) => (
              <li key={t} className="thought-item">
                <p className="thought-text">{t}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Part>
  );
}
