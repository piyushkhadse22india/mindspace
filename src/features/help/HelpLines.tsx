import type { ReactNode } from 'react';
import { INDIA, telHref, type CrisisLine } from './crisisResources';

/**
 * SAFETY-CRITICAL (H-01, H-02). The part of Help now that needs nothing but itself: no storage, no
 * settings, no safety plan. Help now draws it, and it stands alone if the rest can't be drawn.
 */
export function UrgentNote() {
  const { emergency } = INDIA;
  return (
    <p className="urgent">
      If you might act on thoughts of suicide or hurting yourself, call{' '}
      <a href={telHref(emergency.dial)}>{emergency.display}</a> now or go to the nearest hospital
      emergency department.
    </p>
  );
}

function Line({ line, primary }: { line: CrisisLine; primary?: boolean }) {
  return (
    <li className="line">
      <h2>{line.name}</h2>
      <p>{line.description}</p>
      <a className={primary ? 'btn call primary-call' : 'btn call'} href={telHref(line.dial)}>
        Call {line.display}
      </a>
      {line.alternative && (
        <p className="fine">
          Or <a href={telHref(line.alternative.dial)}>{line.alternative.display}</a>
        </p>
      )}
    </li>
  );
}

export function HelpLines(): ReactNode {
  return (
    <ul className="lines">
      {INDIA.lines.map((line, i) => (
        <Line key={line.id} line={line} primary={i === 0} />
      ))}
      <Line line={INDIA.emergency} />
    </ul>
  );
}

/** The same numbers in one line, for a screen that is about something else. */
export function HelpNumbers() {
  const [line] = INDIA.lines;
  const { emergency } = INDIA;
  return (
    <p className="fine help-numbers">
      Need to talk to someone now? Call{' '}
      {line && (
        <>
          <a href={telHref(line.dial)}>{line.display}</a> ({line.name}), or{' '}
        </>
      )}
      <a href={telHref(emergency.dial)}>{emergency.display}</a> in an emergency.
    </p>
  );
}
