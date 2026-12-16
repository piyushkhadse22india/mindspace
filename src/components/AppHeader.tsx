import type { Route } from '../app/useRoute';
import { BrandMark } from '../features/welcome/BrandMark';

interface Props {
  route: Route;
  onNavigate: (route: Route) => void;
}

/** Shown on every screen so Help now is always one tap away (hazard H-02). */
export function AppHeader({ route, onNavigate }: Props) {
  return (
    <header className="app-header">
      <button
        type="button"
        className="brand"
        onClick={() => {
          onNavigate('flow');
        }}
        aria-current={route === 'flow' ? 'page' : undefined}
      >
        <BrandMark className="brand-mark" />
        <span className="brand-text">Mindspace</span>
      </button>
      <nav className="nav" aria-label="Main">
        <button
          type="button"
          className="btn nav-btn"
          onClick={() => {
            onNavigate('history');
          }}
          aria-current={route === 'history' ? 'page' : undefined}
        >
          History
        </button>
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
