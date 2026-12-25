import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
}

/**
 * The buttons that finish a screen, always in the same place: at the bottom, in thumb reach.
 * It sits at the end of the page's flow, so tab order and reading order never change; on a long
 * page it stays in view while the page scrolls behind it.
 */
export function ActionDock({ children, className }: Props) {
  return (
    <div className={['action-dock', className ?? ''].filter(Boolean).join(' ')}>{children}</div>
  );
}
