import { useEffect, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { HoldHint, TouchCompanion } from '../../components/TouchCompanion';
import { PlayInvite } from '../play/PlayInvite';
import { getCameBack } from '../../data/cameBack';
import { getLighter, recordLighter } from '../../data/dumps';
import type { OutcomeSummary } from '../../data/thoughts';
import { describeCameBack } from '../../domain/cameBack';
import { OUTCOME_ORDER, type Outcome } from '../../domain/routing';
import { withViewTransition } from '../../lib/motion';
import { useScreenStart } from '../../lib/useScreenStart';
import { FoldedPage } from './FoldedPage';
import { OpenSteps } from './OpenSteps';
import '../../styles/closed.css';

interface Props {
  summary: OutcomeSummary | null;
  onAgain: () => void;
  /** Night mode: the unload is saved for the morning; offer to sort it now anyway. */
  onSortNow?: () => void;
  /** After a completed sort: the optional one-tap "Lighter than before?" (PRD R16). */
  sortedDumpId?: number;
  /** The person went to Help now from the safety check: plain words, no companion (UX-3). */
  afterCrisis?: boolean;
  /** Touched, the companion offers to play (R28). Not at night, and never after a crisis. */
  onPlay?: () => void;
  /** The safety question has come up: a calm face, and nothing about what was done (H-10). */
  quiet?: boolean;
  /** The small steps not done yet may be offered: not at night, nor after that question. */
  offersSteps?: boolean;
}

/** What happened to the thoughts, in words. Never a total, never a count of what was "sorted". */
const CHIPS: Record<Outcome, (count: number) => string> = {
  act: (n) => `${n} small ${n === 1 ? 'step' : 'steps'}`,
  plan: (n) => `${n} planned`,
  soothe: (n) => `${n} soothed`,
  release: (n) => `${n} let go`,
};

/** The deliberate ending: nothing left to do. At most a small step they wrote, if they feel like it. */
export function ClosedScreen({ afterCrisis, ...props }: Props) {
  return afterCrisis ? <PlainClose onAgain={props.onAgain} /> : <Saved {...props} />;
}

/**
 * Right after someone said they might not be safe: no face, no glow, no breezy words.
 * Help now stays in the header, one tap away.
 */
function PlainClose({ onAgain }: Pick<Props, 'onAgain'>) {
  const headingRef = useScreenStart();
  return (
    <section className="screen closed plain" aria-labelledby="closed-title">
      <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
        Your words are saved.
      </h1>
      <p className="calm">Look after yourself first.</p>
      <div className="closed-actions">
        <button type="button" className="btn link" onClick={onAgain}>
          Back to the start
        </button>
      </div>
    </section>
  );
}

function Saved({
  summary,
  onAgain,
  onSortNow,
  sortedDumpId,
  onPlay,
  quiet = false,
  offersSteps = false,
}: Omit<Props, 'afterCrisis'>) {
  const [resting, setResting] = useState(false);
  const [invited, setInvited] = useState(false);
  // Counts the ticks, so the companion hops again for each one.
  const [glad, setGlad] = useState(0);
  // On arrival, and again when "Done for now" replaces the words: the new heading is read out.
  const headingRef = useScreenStart(resting ? 'resting' : 'saved');
  const night = onSortNow !== undefined;
  const mayPlay = onPlay !== undefined && !night && !resting;
  const offersPlay = mayPlay && invited;
  const outcomes = summary && !quiet ? OUTCOME_ORDER.filter((o) => summary[o] > 0) : [];
  const mood = quiet ? 'calm' : 'happy';

  const again = (
    <button type="button" className="btn link" onClick={onAgain}>
      Put something else down
    </button>
  );

  return (
    <section className="screen closed saved" aria-labelledby="closed-title">
      <div className="closed-body">
        <div className="closed-pebble">
          <div className="on-page" data-glad={glad === 0 ? undefined : glad % 2}>
            <TouchCompanion
              mood={resting || night ? 'sleepy' : mood}
              size={128}
              hold
              {...(resting || offersPlay ? {} : { describedBy: 'hold-hint' })}
              {...(mayPlay
                ? {
                    onTouched: () => {
                      setInvited(true);
                    },
                  }
                : {})}
            />
            <FoldedPage />
          </div>
          {offersPlay ? <PlayInvite onPlay={onPlay} /> : !resting && <HoldHint id="hold-hint" />}
        </div>
        {resting ? (
          <div className="closed-words">
            <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
              See you later.
            </h1>
            {night && <p className="calm">Sleep well.</p>}
          </div>
        ) : (
          <>
            <div className="closed-words">
              <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
                Saved.
              </h1>
              <p className="calm">
                {night ? 'It’ll be here in the morning.' : 'You don’t need to hold this right now.'}
              </p>
            </div>
            {summary && outcomes.length > 0 && (
              <ul className="outcome-chips" aria-label="What you did">
                {outcomes.map((o) => (
                  <li key={o} className={`outcome-chip outcome-${o}`}>
                    {CHIPS[o](summary[o])}
                  </li>
                ))}
              </ul>
            )}
            {sortedDumpId !== undefined && (
              <>
                <AfterSort dumpId={sortedDumpId} />
                {/* Last, so that it never pushes the question out from under a finger. */}
                {offersSteps && !quiet && (
                  <OpenSteps
                    dumpId={sortedDumpId}
                    onDone={() => {
                      setGlad((n) => n + 1);
                    }}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
      <ActionDock>
        {!resting && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              withViewTransition(() => {
                setResting(true);
              });
            }}
          >
            Done for now
          </button>
        )}
        <div className="closed-links">
          {!resting && onSortNow && (
            <button type="button" className="btn link" onClick={onSortNow}>
              Sort it now instead
            </button>
          )}
          {again}
        </div>
      </ActionDock>
    </section>
  );
}

/** How long the question waits for "This came back". A later answer is dropped, never shown. */
const CAME_BACK_CAP_MS = 500;

interface AfterSortState {
  /** "This came back" (PRD R18), or '' when nothing did. */
  line: string;
  /** False when "Lighter than before?" was already answered: never ask twice (UX-4). */
  ask: boolean;
}

/**
 * What a finished sort may add: one gentle line when a thought closely matches one from an earlier
 * entry, then "Lighter than before?". Both arrive together, so the line can never push the question
 * out from under a finger. Never after the crisis route (that close has no sortedDumpId), and no
 * line when the entry would trigger the safety check (getCameBack returns null).
 */
function AfterSort({ dumpId }: { dumpId: number }) {
  const [after, setAfter] = useState<AfterSortState | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cap = new Promise<string>((resolve) => {
      timer = setTimeout(() => {
        resolve('');
      }, CAME_BACK_CAP_MS);
    });
    const cameBack = getCameBack(dumpId).then(
      (found) => (found ? describeCameBack(found) : ''),
      () => '',
    );
    const unanswered = getLighter(dumpId).then(
      (lighter) => lighter === null,
      () => true,
    );
    void Promise.all([Promise.race([cameBack, cap]), unanswered]).then(([line, ask]) => {
      if (!cancelled) setAfter({ line, ask });
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dumpId]);

  return (
    <div className={after?.ask === false ? 'closed-after' : 'closed-after open'}>
      {/* Mounted before it has anything to say, so the line is announced (WCAG 4.1.3). */}
      <p className={after?.line ? 'hint came-back rise' : 'hint came-back'} role="status">
        {after?.line ?? ''}
      </p>
      {after?.ask && <LighterCheck dumpId={dumpId} />}
    </div>
  );
}

/** Optional, asked once, never repeated: a quiet signal of whether the session helped. */
function LighterCheck({ dumpId }: { dumpId: number }) {
  const [state, setState] = useState<'asking' | 'busy' | 'saved' | 'error'>('asking');
  const thanksRef = useRef<HTMLParagraphElement>(null);

  // The buttons are replaced by the thanks: move focus there, not to the page (A11Y-2).
  useEffect(() => {
    if (state === 'saved') thanksRef.current?.focus();
  }, [state]);

  const answer = (lighter: boolean) => {
    if (state === 'busy' || state === 'saved') return;
    setState('busy');
    recordLighter(dumpId, lighter).then(
      () => {
        setState('saved');
      },
      () => {
        setState('error');
      },
    );
  };

  return (
    <div className="lighter-slot">
      {state === 'saved' ? (
        <p ref={thanksRef} className="hint lighter-done" role="status" tabIndex={-1}>
          Thanks. That stays on this device.
        </p>
      ) : (
        <div className="lighter" role="group" aria-labelledby="lighter-q">
          <p id="lighter-q" className="lighter-q">
            Lighter than before?
          </p>
          <div className="lighter-options">
            <button
              type="button"
              className="btn small"
              onClick={() => {
                answer(true);
              }}
            >
              Yes
            </button>
            <button
              type="button"
              className="btn small"
              onClick={() => {
                answer(false);
              }}
            >
              Not really
            </button>
          </div>
          {state === 'error' && (
            <p className="error" role="alert">
              Couldn’t save that. It’s fine to skip it.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
