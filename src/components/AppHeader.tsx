interface Props {
  onHelp: () => void;
  helpOpen: boolean;
}

/** Shown on every screen so Help now is always one tap away (hazard H-02). */
export function AppHeader({ onHelp, helpOpen }: Props) {
  return (
    <header className="app-header">
      <span className="brand" aria-hidden="true">
        Mindspace
      </span>
      {!helpOpen && (
        <button type="button" className="btn help-btn" onClick={onHelp}>
          Help now
        </button>
      )}
    </header>
  );
}
