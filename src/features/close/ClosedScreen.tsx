import { useEffect, useRef, useState } from 'react';
import { Companion } from '../../components/Companion';
import { getCameBack } from '../../data/cameBack';
import { getLighter, recordLighter } from '../../data/dumps';
import { describeCameBack } from '../../domain/cameBack';
import type { OutcomeSummary } from '../../data/thoughts';
import { OUTCOME_ORDER } from '../../domain/routing';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import '../../styles/flow.css';

interface Props {
  summary: OutcomeSummary | null;
  onAgain: () => void;
  /** Night mode: the unload is saved for the morning; offer to sort it now anyway. */
  onSortNow?: () => void;
  /** After a completed sort: the optional one-tap "Lighter than before?" (PRD R16). */
  sortedDumpId?: number;
  /** The person went to Help now from the safety check: plain words, no companion (UX-3). */
  afterCrisis?: boolean;
}

const PHRASES: Record<keyof OutcomeSummary, string> = {
  act: 'to act on',
  plan: 'planned for later',
  soothe: 'to soothe',
  release: 'released',
};

export function describeSummary(summary: OutcomeSummary): string {
  const total = Object.values(summary).reduce((a, b) => a + b, 0);
  const parts = (Object.keys(PHRASES) as (keyof OutcomeSummary)[])
    .filter((k) => summary[k] > 0)
    .map((k) => `${summary[k]} ${PHRASES[k]}`);
  return `${total} ${total === 1 ? 'thought' : 'thoughts'}: ${parts.join(', ')}.`;
}

/** The deliberate ending: no further suggestions, nothing left to do. */
export function ClosedScreen({ summary, onAgain, onSortNow, sortedDumpId, afterCrisis }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();

  if (afterCrisis) {
    // Right after someone said they might not be safe: no face, no glow, no breezy words.
    // Help now stays in the header, one tap away.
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

  const total = summary ? Object.values(summary).reduce((a, b) => a + b, 0) : 0;
  return (
    <section className="screen closed" aria-labelledby="closed-title">
      <Companion mood={onSortNow ? 'sleepy' : 'happy'} animated className="pop" />
      <h1 id="closed-title" ref={headingRef} tabIndex={-1}>
        Saved.
      </h1>
      <p className="calm">
        {onSortNow ? 'It’ll be here in the morning.' : 'You don’t need to hold this right now.'}
      </p>
      {onSortNow && <p className="hint">Sleep well.</p>}
      {summary && total > 0 && (
        <>
          <p className="closed-count">
            {total} {total === 1 ? 'thought' : 'thoughts'} sorted
          </p>
          <ul className="outcome-chips" aria-label={describeSummary(summary)}>
            {OUTCOME_ORDER.filter((o) => summary[o] > 0).map((o) => (
              <li key={o} className={`outcome-chip outcome-${o}`}>
                {summary[o]} {PHRASES[o]}
              </li>
            ))}
          </ul>
        </>
      )}
      {sortedDumpId !== undefined && <CameBackLine dumpId={sortedDumpId} />}
      {sortedDumpId !== undefined && <LighterCheck dumpId={sortedDumpId} />}
      <div className="closed-actions">
        <button type="button" className="btn primary" onClick={onAgain}>
          Put something else down
        </button>
        {onSortNow && (
          <button type="button" className="btn link" onClick={onSortNow}>
            Sort it now instead
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * "This came back" (PRD R18): one gentle line when a thought just sorted closely matches one from
 * an earlier entry. Never a count. Never after the crisis route (that close has no sortedDumpId)
 * and off whenever the entry would trigger the safety check (getCameBack returns null).
 */
function CameBackLine({ dumpId }: { dumpId: number }) {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    getCameBack(dumpId).then(
      (found) => {
        if (!cancelled) setLine(found ? describeCameBack(found) : null);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [dumpId]);
  if (!line) return null;
  return <p className="hint came-back rise">{line}</p>;
}

type LighterState = 'loading' | 'asking' | 'busy' | 'saved' | 'answered' | 'error';

/** Optional, asked once, never repeated: a quiet signal of whether the session helped. */
function LighterCheck({ dumpId }: { dumpId: number }) {
  const [state, setState] = useState<LighterState>('loading');
  const thanksRef = useRef<HTMLParagraphElement>(null);

  // Already answered (a second visit to this screen): don't ask again (UX-4).
  useEffect(() => {
    let cancelled = false;
    getLighter(dumpId).then(
      (lighter) => {
        if (!cancelled) setState(lighter === null ? 'asking' : 'answered');
      },
      () => {
        if (!cancelled) setState('asking');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [dumpId]);

  // The buttons are replaced by the thanks: move focus there, not to the page (A11Y-2).
  useEffect(() => {
    if (state === 'saved') thanksRef.current?.focus();
  }, [state]);

  const answer = (lighter: boolean) => {
    if (state !== 'asking' && state !== 'error') return;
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

  let content = null;
  if (state === 'saved') {
    content = (
      <p ref={thanksRef} className="hint lighter-done" role="status" tabIndex={-1}>
        Thanks. That stays on this device.
      </p>
    );
  } else if (state === 'asking' || state === 'busy' || state === 'error') {
    content = (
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
    );
  }
  if (state === 'answered') return null;
  return <div className="lighter-slot">{content}</div>;
}
