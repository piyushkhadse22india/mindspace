import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from '../components/AppHeader';
import { ClosedScreen } from '../features/close/ClosedScreen';
import { HelpScreen } from '../features/help/HelpScreen';
import { UnloadScreen } from '../features/unload/UnloadScreen';

type FlowScreen = 'unload' | 'closed';
const HELP_HASH = '#help';

function helpRequested(): boolean {
  return window.location.hash === HELP_HASH;
}

export function App() {
  const [screen, setScreen] = useState<FlowScreen>('unload');
  // Help is an overlay on the flow, reachable by link (#help) and from every screen.
  const [helpOpen, setHelpOpen] = useState(helpRequested);

  useEffect(() => {
    const onHashChange = () => {
      setHelpOpen(helpRequested());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const openHelp = useCallback(() => {
    window.location.hash = HELP_HASH;
    setHelpOpen(true);
  }, []);

  const closeHelp = useCallback(() => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setHelpOpen(false);
  }, []);

  return (
    <div className="app">
      <AppHeader onHelp={openHelp} helpOpen={helpOpen} />
      <main id="main">
        {helpOpen ? (
          <HelpScreen onBack={closeHelp} />
        ) : screen === 'unload' ? (
          <UnloadScreen
            onSaved={() => {
              setScreen('closed');
            }}
          />
        ) : (
          <ClosedScreen
            onAgain={() => {
              setScreen('unload');
            }}
          />
        )}
      </main>
    </div>
  );
}
