import type { ReactNode } from 'react';
import { useFocusOnMount } from '../../lib/useFocusOnMount';

interface Props {
  title: string;
  thought?: string;
  children: ReactNode;
  error?: string | null;
}

export function StepLayout({ title, thought, children, error }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section className="screen respond" aria-labelledby="respond-title">
      <h1 id="respond-title" ref={headingRef} tabIndex={-1}>
        {title}
      </h1>
      {thought && <blockquote className="thought">{thought}</blockquote>}
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export const SAVE_ERROR = 'Couldn’t save that just now. Please try again, or choose Not now.';
