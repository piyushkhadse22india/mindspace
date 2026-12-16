import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
}

/** The raised surface of Direction D: borderless, rounded, sitting on a ledge. */
export function Card({ children, className }: Props) {
  return <div className={['d-card', className ?? ''].filter(Boolean).join(' ')}>{children}</div>;
}
