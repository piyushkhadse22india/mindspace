import { useEffect, useState } from 'react';
import type { Route } from '../app/useRoute';
import { useLockStatus } from '../features/lock/useLockStatus';
import { GlowBackdrop } from './GlowBackdrop';

interface Props {
  route: Route;
  onNavigate: (route: Route) => void;
  /**
   * No glow behind the header. For Help now, the safety check and the close after the crisis
   * route, which stay plain (docs/design/direction-d.md, UX-3 and UX-11).
   */
  plain?: boolean;
}

/** Whether the page has moved under the header, so the header needs a ground of its own. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const read = () => {
      setScrolled(window.scrollY > 4);
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => {
      window.removeEventListener('scroll', read);
    };
  }, []);
  return scrolled;
}

/**
 * Shown on every screen so Help now is always one tap away (hazard H-02). It stays in view while a
 * long page scrolls (SEC3-8); on Help now itself it scrolls away, as the helplines matter more.
 */
export function AppHeader({ route, onNavigate, plain = false }: Props) {
  // While locked, History would only show the lock screen again: a dead tap (UX-9).
  const locked = useLockStatus() === 'locked';
  const scrolled = useScrolled();
  // Your data and the look-back live under History, so it marks where you are there too (QA-17).
  const underHistory = route === 'data' || route === 'look-back';
  const historyCurrent = route === 'history' ? 'page' : underHistory ? 'true' : undefined;
  return (
    <>
      {/* One soft light source behind everything; none where the screen must stay plain. Outside
          the header: inside its layer, the light would shine over the page's words (A11Y2-1). */}
      {!plain && route !== 'help' && <GlowBackdrop />}
      <header
        className={route === 'help' ? 'app-header' : 'app-header stays'}
        data-scrolled={scrolled || undefined}
      >
        <button
          type="button"
          className="brand"
          onClick={() => {
            onNavigate('flow');
          }}
          aria-current={route === 'flow' ? 'page' : undefined}
        >
          Mindspace
        </button>
        <nav className="nav" aria-label="Main">
          {!locked && (
            <button
              type="button"
              className="btn nav-btn"
              onClick={() => {
                onNavigate('history');
              }}
              aria-current={historyCurrent}
            >
              History
            </button>
          )}
          {route !== 'help' && (
            <button
              type="button"
              className="btn help-btn"
              onClick={() => {
                onNavigate('help');
              }}
            >
              Help now
            </button>
          )}
        </nav>
      </header>
    </>
  );
}
