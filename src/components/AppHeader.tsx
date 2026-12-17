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

/** Shown on every screen so Help now is always one tap away (hazard H-02). */
export function AppHeader({ route, onNavigate, plain = false }: Props) {
  // While locked, History would only show the lock screen again: a dead tap (UX-9).
  const locked = useLockStatus() === 'locked';
  // Your data lives under History, so History marks where you are there too (QA-17).
  const historyCurrent = route === 'history' ? 'page' : route === 'data' ? 'true' : undefined;
  return (
    <header className="app-header">
      {/* One soft light source behind everything; none where the screen must stay plain. */}
      {!plain && route !== 'help' && <GlowBackdrop />}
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
  );
}
