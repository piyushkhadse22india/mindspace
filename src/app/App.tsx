import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { AppHeader } from '../components/AppHeader';
import { recordLighter } from '../data/dumps';
import { getNightSetting } from '../data/settings';
import { findUnsortedDump, type OutcomeSummary } from '../data/thoughts';
import { isNight } from '../domain/night';
import { needsSafetyCheck } from '../domain/safety';
import { ClosedScreen } from '../features/close/ClosedScreen';
import { DataScreen } from '../features/data/DataScreen';
import { HelpScreen } from '../features/help/HelpScreen';
import { HistoryScreen } from '../features/history/HistoryScreen';
import { SafetyCheckScreen } from '../features/safety/SafetyCheckScreen';
import { SeparateScreen } from '../features/separate/SeparateScreen';
import { SortScreen } from '../features/sort/SortScreen';
import { UnloadScreen } from '../features/unload/UnloadScreen';
import { WelcomeScreen } from '../features/welcome/WelcomeScreen';
import { hasBeenWelcomed, markWelcomed } from '../features/welcome/welcomed';
import { initLock } from '../data/appLock';
import { LockScreen } from '../features/lock/LockScreen';
import { useAutoLock, useLockStatus } from '../features/lock/useLockStatus';
import { withViewTransition } from '../lib/motion';
import { flowReducer, initialFlow, type FlowEvent } from './flow';
import { useRoute, type Route } from './useRoute';

const CLOCK_TICK_MS = 60_000;

export function App() {
  const [flow, rawDispatch] = useReducer(flowReducer, initialFlow);
  const { route, navigate: rawNavigate } = useRoute();
  // Screen changes animate through View Transitions where allowed (src/lib/motion.ts).
  const dispatch = useCallback((event: FlowEvent) => {
    withViewTransition(() => {
      rawDispatch(event);
    });
  }, []);
  const navigate = useCallback(
    (next: Route) => {
      withViewTransition(() => {
        rawNavigate(next);
      });
    },
    [rawNavigate],
  );
  const [unsorted, setUnsorted] = useState<{ dumpId: number; separated: boolean } | null>(null);
  const nightSetting = useLiveQuery(getNightSetting, []);
  const welcomed = useLiveQuery(hasBeenWelcomed, []);
  const [clock, setClock] = useState(() => new Date());
  const lockStatus = useLockStatus();

  useEffect(() => {
    initLock().catch(() => undefined);
  }, []);
  useAutoLock();

  // Re-check the time every minute so night mode starts and ends on its own.
  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date());
    }, CLOCK_TICK_MS);
    return () => {
      clearInterval(id);
    };
  }, []);

  const night = nightSetting !== undefined && isNight(clock, nightSetting);
  const nightView =
    night && route === 'flow' && (flow.screen === 'unload' || flow.screen === 'closed');

  useEffect(() => {
    document.documentElement.classList.toggle('night', nightView);
  }, [nightView]);

  // Offer to resume an earlier unsorted dump, quietly, only on the Unload screen.
  useEffect(() => {
    if (flow.screen !== 'unload' || route !== 'flow') return;
    let cancelled = false;
    findUnsortedDump()
      .then((found) => {
        if (!cancelled) setUnsorted(found);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [flow.screen, route]);

  const onSorted = useCallback(
    (summary: OutcomeSummary) => {
      dispatch({ type: 'sorted', summary });
    },
    [dispatch],
  );

  // App lock (ADR 0009): nothing private renders until we know the lock state; Help now never waits.
  const gated = route !== 'help' && lockStatus !== 'disabled' && lockStatus !== 'unlocked';

  let screen;
  if (gated) {
    screen =
      lockStatus === 'locked' ? (
        <LockScreen
          onHelp={() => {
            navigate('help');
          }}
        />
      ) : (
        <section className="screen" aria-busy="true" />
      );
  } else
    switch (route) {
      case 'help':
        screen = (
          <HelpScreen
            onBack={() => {
              navigate('flow');
            }}
          />
        );
        break;
      case 'history':
        screen = (
          <HistoryScreen
            onSort={(dumpId, separated) => {
              dispatch({ type: 'resume', dumpId, separated });
              navigate('flow');
            }}
            onOpenData={() => {
              navigate('data');
            }}
          />
        );
        break;
      case 'data':
        screen = <DataScreen />;
        break;
      case 'flow':
        // First open: a short welcome (Help now stays in the header). Nothing while we check.
        if (welcomed !== true) {
          screen =
            welcomed === false ? (
              <WelcomeScreen
                onStart={() => {
                  markWelcomed().catch(() => undefined);
                }}
              />
            ) : null;
          break;
        }
        switch (flow.screen) {
          case 'unload':
            screen = (
              <UnloadScreen
                night={night}
                onSaved={(dumpId, text) => {
                  dispatch({
                    type: 'saved',
                    dumpId,
                    needsSafetyCheck: needsSafetyCheck(text),
                    night: nightSetting !== undefined && isNight(new Date(), nightSetting),
                  });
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
                  navigate('help');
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
          case 'closed': {
            const { laterDumpId, sortedDumpId } = flow;
            screen = (
              <ClosedScreen
                summary={flow.summary}
                onAgain={() => {
                  dispatch({ type: 'start-again' });
                }}
                {...(laterDumpId === undefined
                  ? {}
                  : {
                      onSortNow: () => {
                        dispatch({ type: 'sort-now', dumpId: laterDumpId });
                      },
                    })}
                {...(sortedDumpId === undefined
                  ? {}
                  : { onLighter: (lighter: boolean) => recordLighter(sortedDumpId, lighter) })}
              />
            );
            break;
          }
        }
        break;
    }

  return (
    <div className="app">
      <AppHeader route={route} onNavigate={navigate} />
      <main id="main">{screen}</main>
    </div>
  );
}
