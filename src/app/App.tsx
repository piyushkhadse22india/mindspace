import { useCallback, useEffect, useReducer, useState } from 'react';
import { AppHeader } from '../components/AppHeader';
import { findUnsortedDump } from '../data/thoughts';
import { needsSafetyCheck } from '../domain/safety';
import { ClosedScreen } from '../features/close/ClosedScreen';
import { HelpScreen } from '../features/help/HelpScreen';
import { SafetyCheckScreen } from '../features/safety/SafetyCheckScreen';
import { SeparateScreen } from '../features/separate/SeparateScreen';
import { SortScreen } from '../features/sort/SortScreen';
import { UnloadScreen } from '../features/unload/UnloadScreen';
import { flowReducer, initialFlow } from './flow';
import type { OutcomeSummary } from '../data/thoughts';

const HELP_HASH = '#help';

function helpRequested(): boolean {
  return window.location.hash === HELP_HASH;
}

export function App() {
  const [flow, dispatch] = useReducer(flowReducer, initialFlow);
  // Help is an overlay on the flow, reachable by link (#help) and from every screen.
  const [helpOpen, setHelpOpen] = useState(helpRequested);
  const [unsorted, setUnsorted] = useState<{ dumpId: number; separated: boolean } | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setHelpOpen(helpRequested());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  // Offer to resume an earlier unsorted dump, quietly, only on the Unload screen.
  useEffect(() => {
    if (flow.screen !== 'unload') return;
    let cancelled = false;
    findUnsortedDump()
      .then((found) => {
        if (!cancelled) setUnsorted(found);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [flow.screen]);

  const openHelp = useCallback(() => {
    window.location.hash = HELP_HASH;
    setHelpOpen(true);
  }, []);

  const closeHelp = useCallback(() => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setHelpOpen(false);
  }, []);

  const onSorted = useCallback((summary: OutcomeSummary) => {
    dispatch({ type: 'sorted', summary });
  }, []);

  let screen;
  if (helpOpen) {
    screen = <HelpScreen onBack={closeHelp} />;
  } else {
    switch (flow.screen) {
      case 'unload':
        screen = (
          <UnloadScreen
            onSaved={(dumpId, text) => {
              dispatch({ type: 'saved', dumpId, needsSafetyCheck: needsSafetyCheck(text) });
            }}
            {...(unsorted
              ? {
                  onResume: () => {
                    dispatch({ type: 'resume', ...unsorted });
                  },
                }
              : {})}
          />
        );
        break;
      case 'safety-check':
        screen = (
          <SafetyCheckScreen
            onNeedsHelp={() => {
              dispatch({ type: 'went-to-help' });
              openHelp();
            }}
            onSafe={() => {
              dispatch({ type: 'safe-to-continue' });
            }}
          />
        );
        break;
      case 'separate':
        screen = (
          <SeparateScreen
            dumpId={flow.dumpId}
            onSeparated={() => {
              dispatch({ type: 'separated' });
            }}
            onSaveWithoutSorting={() => {
              dispatch({ type: 'saved-without-sorting' });
            }}
          />
        );
        break;
      case 'sort':
        screen = <SortScreen dumpId={flow.dumpId} onSorted={onSorted} />;
        break;
      case 'closed':
        screen = (
          <ClosedScreen
            summary={flow.summary}
            onAgain={() => {
              dispatch({ type: 'start-again' });
            }}
          />
        );
        break;
    }
  }

  return (
    <div className="app">
      <AppHeader onHelp={openHelp} helpOpen={helpOpen} />
      <main id="main">{screen}</main>
    </div>
  );
}
