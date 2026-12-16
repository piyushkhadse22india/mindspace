import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
}

/** What the companion "says". Real, visible text: the companion itself is decorative. */
export function SpeechBubble({ children, className }: Props) {
  return <div className={['bubble', className ?? ''].filter(Boolean).join(' ')}>{children}</div>;
}
