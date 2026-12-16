import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { getSafetyPlan } from '../../data/safetyPlan';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { INDIA, telHref, type CrisisLine } from './crisisResources';
import { SafetyPlanCard, SafetyPlanEditor } from './SafetyPlan';
import '../../styles/utility.css';

interface Props {
  onBack: () => void;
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

/**
 * Crisis support. Safety-critical: shows people a way to reach humans, does no analysis
 * and asks nothing. See docs/safety/clinical-safety.md before changing anything here.
 *
 * Order matters (H-21): urgent instruction, the person's own plan if they made one,
 * the helplines, and only then any plan editing.
 */
export function HelpScreen({ onBack }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const region = INDIA;
  const plan = useLiveQuery(getSafetyPlan, []);
  const [editing, setEditing] = useState(false);
  const [returnFocus, setReturnFocus] = useState(false);

  const doneEditing = () => {
    setEditing(false);
    setReturnFocus(true);
  };

  return (
    <section className="screen help" aria-labelledby="help-title">
      <h1 id="help-title" ref={headingRef} tabIndex={-1}>
        You don&rsquo;t have to handle this alone
      </h1>
      <p className="urgent">
        If you might act on thoughts of suicide or hurting yourself, call{' '}
        <a href={telHref(region.emergency.dial)}>{region.emergency.display}</a> now or go to the
        nearest hospital emergency department.
      </p>
      {plan && !editing && (
        <SafetyPlanCard
          plan={plan}
          focus={returnFocus}
          onEdit={() => {
            setEditing(true);
          }}
        />
      )}
      <ul className="lines">
        {region.lines.map((line, i) => (
          <Line key={line.id} line={line} primary={i === 0} />
        ))}
        <Line line={region.emergency} />
      </ul>
      {editing ? (
        <SafetyPlanEditor plan={plan ?? null} onDone={doneEditing} />
      ) : (
        plan === null && (
          <section className="plan-empty" aria-labelledby="plan-empty-title">
            <h2 id="plan-empty-title">Your plan</h2>
            <p className="hint">
              Add someone you can call and a few things that help. They&rsquo;ll show at the top of
              this screen.
            </p>
            <button
              type="button"
              className="btn small"
              onClick={() => {
                setEditing(true);
              }}
            >
              Make a plan
            </button>
          </section>
        )
      )}
      <p className="fine">
        Mindspace is not an emergency service and can&rsquo;t contact anyone for you.
      </p>
      <button type="button" className="btn" onClick={onBack}>
        Back to Mindspace
      </button>
    </section>
  );
}
