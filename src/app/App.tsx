import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { AppHeader } from '../components/AppHeader';
import { CrashGuard } from '../components/CrashGuard';
import { draftsNeedSafetyCheck, pruneSeparateDraft } from '../data/drafts';
import { OFFER_AGAIN_AFTER_MS } from '../data/checkIns';
import { forgetQuestion, keepQuestion, readQuestion } from '../data/openQuestion';
import { getNightSetting, getWorryTime } from '../data/settings';
import { findUnsortedDump, type OutcomeSummary, type UnsortedDump } from '../data/thoughts';
import { isNight } from '../domain/night';
import { needsSafetyCheck } from '../domain/safety';
import { isWorryTimeNow } from '../domain/worryTime';
import { ClosedScreen } from '../features/close/ClosedScreen';
import { DataScreen } from '../features/data/DataScreen';
import { HelpScreen } from '../features/help/HelpScreen';
import { HistoryScreen } from '../features/history/HistoryScreen';
import { LookBackScreen } from '../features/lookback/LookBackScreen';
import { PlayScreen } from '../features/play/PlayScreen';
import { HelpOnly, ProblemScreen, StorageProblem } from '../features/problem/ProblemScreen';
import { SafetyCheckScreen } from '../features/safety/SafetyCheckScreen';
import { SeparateScreen } from '../features/separate/SeparateScreen';
import { SortScreen } from '../features/sort/SortScreen';
import { UnloadScreen } from '../features/unload/UnloadScreen';
import { WelcomeScreen } from '../features/welcome/WelcomeScreen';
import { hasBeenWelcomed, markWelcomed } from '../features/welcome/welcomed';
import { initLock, onErasedElsewhere } from '../data/appLock';
import { LockScreen } from '../features/lock/LockScreen';
import { useAutoLock, useLockStatus } from '../features/lock/useLockStatus';
import { showLight, useWantsLight } from '../lib/appearance';
import { withViewTransition } from '../lib/motion';
import { UpdatePrompt } from '../pwa/UpdatePrompt';
import {
  flowReducer,
  isInSession,
  isPlainScreen,
  questionIn,
  startingFlow,
  type FlowEvent,
  type SortAt,
} from './flow';
import { useFlowHistory } from './useFlowHistory';
import { useRoute, type Route } from './useRoute';
import { useUnkeptWords } from './useUnkeptWords';

const CLOCK_TICK_MS = 60_000;
/** How long storage may take to answer before the person is told that it doesn't. */
export const STORAGE_WAIT_MS = 8_000;
const reload = () => {
  window.location.reload();
};
/** Marks the play screen's place in the browser's history when a screen of ours opened it. */
const OPENED_HERE = { openedHere: true };

export function App() {
  // A reload comes back to the safety question if it was on screen, never past it (H-28, H-30).
  const [atStart] = useState(readQuestion);
  const [flow, rawDispatch] = useReducer(flowReducer, atStart, startingFlow);
  // Once the safety question has come up, the start of the app stays quiet (UX2-1), for as long as
  // Mindspace stays open in this tab (src/data/openQuestion.ts).
  const [quiet, setQuiet] = useState(atStart.cameUp);
  if (flow.screen === 'safety-check' && !quiet) setQuiet(true);
  useEffect(() => {
    if (quiet) keepQuestion(questionIn(flow));
  }, [quiet, flow]);
  const { route: asked, navigate: rawNavigate } = useRoute();
  // `undefined` until looked up.
  const [unsorted, setUnsorted] = useState<UnsortedDump | null | undefined>(undefined);
  const lockStatus = useLockStatus();
  // Words waiting in any box count too: they bring the question as soon as they are put down.
  const heavyDraft =
    useLiveQuery(() => draftsNeedSafetyCheck().catch(() => false), [lockStatus]) === true;
  // No playing after that either, nor while an entry still has the question to come (H-29).
  const noPlay = quiet || heavyDraft || unsorted?.needsSafetyCheck === true;
  const route = asked === 'play' && noPlay ? 'flow' : asked;
  useEffect(() => {
    // Not left in the address either: a reload would open it again, over the question.
    if (asked === 'play' && noPlay) rawNavigate('flow');
  }, [asked, noPlay, rawNavigate]);
  const current = useRef({ flow, route });
  useLayoutEffect(() => {
    current.current = { flow, route };
  });

  // Screen changes animate through View Transitions where allowed (src/lib/motion.ts), except
  // anything to or from Help now, the safety check or the close after it: those never move.
  const dispatch = useCallback((event: FlowEvent) => {
    const { flow: now, route: where } = current.current;
    const next = flowReducer(now, event);
    const animate = where !== 'help' && !isPlainScreen(now) && !isPlainScreen(next);
    withViewTransition(
      () => {
        rawDispatch(event);
      },
      { animate },
    );
  }, []);
  const navigate = useCallback(
    (next: Route) => {
      const { flow: now, route: where } = current.current;
      const animate = where !== 'help' && next !== 'help' && !isPlainScreen(now);
      withViewTransition(
        () => {
          rawNavigate(next);
        },
        { animate },
      );
    },
    [rawNavigate],
  );
  const play = noPlay
    ? {}
    : {
        onPlay: () => {
          withViewTransition(() => {
            rawNavigate('play');
            window.history.replaceState(OPENED_HERE, '');
          });
        },
      };
  // One of these that can't be read must never stop the whole app.
  const nightSetting = useLiveQuery(() => getNightSetting().catch(() => 'auto' as const), []);
  const worryTime = useLiveQuery(() => getWorryTime().catch(() => null), []) ?? null;
  const welcomed = useLiveQuery(() => hasBeenWelcomed().catch(() => true), []);
  const [clock, setClock] = useState(() => new Date());
  // When a session was last closed: no plan card straight after "You don't need to hold this".
  const [closedAt, setClosedAt] = useState<number | null>(null);

  // Storage that fails, or never answers, is said out loud: an empty page tells nobody anything.
  const [noStorage, setNoStorage] = useState(false);
  useEffect(() => {
    const late = setTimeout(() => {
      setNoStorage(true);
    }, STORAGE_WAIT_MS);
    initLock().then(
      () => {
        clearTimeout(late);
        setNoStorage(false);
      },
      () => {
        clearTimeout(late);
        setNoStorage(true);
      },
    );
    return () => {
      clearTimeout(late);
    };
  }, []);
  useAutoLock();

  // Everything was erased in another tab: whatever was open here is gone, so start again.
  useEffect(
    () =>
      onErasedElsewhere(() => {
        forgetQuestion();
        rawDispatch({ type: 'reset' });
        rawNavigate('flow');
      }),
    [rawNavigate],
  );

  // Re-check the time every minute, so night mode and worry time start and end on their own, and at
  // once when the app comes back into view: a sleeping phone doesn't count the minutes.
  useEffect(() => {
    const tick = () => {
      setClock(new Date());
    };
    const id = setInterval(tick, CLOCK_TICK_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const night = nightSetting !== undefined && isNight(clock, nightSetting);
  // Help now, the safety check and the close after it look the same at any hour (H-17).
  const nightView = night && route !== 'help' && !(route === 'flow' && isPlainScreen(flow));

  useEffect(() => {
    document.documentElement.classList.toggle('night', nightView);
  }, [nightView]);

  // The light theme (R27) gives way in night hours on every screen, Help now too: it keeps its usual
  // dark look then. Until the night setting is known, night hours count as night.
  const light = useWantsLight() && !isNight(clock, nightSetting ?? 'auto');
  useLayoutEffect(() => {
    showLight(light);
  }, [light]);

  // Offer to resume an earlier unsorted dump, quietly, only on the Unload screen. Playing asks too,
  // and Settings, which offers it: whether the safety question is still to come.
  const readable = lockStatus === 'disabled' || lockStatus === 'unlocked';
  useEffect(() => {
    const onUnload = flow.screen === 'unload' && route === 'flow';
    // While locked it can't be read; once unlocked, it is looked up (again).
    if (!readable || (!onUnload && route !== 'play' && route !== 'data')) return;
    let cancelled = false;
    if (onUnload) pruneSeparateDraft().catch(() => undefined);
    findUnsortedDump()
      .then((found) => {
        if (!cancelled) setUnsorted(found);
      })
      .catch(() => {
        if (!cancelled) setUnsorted((before) => before ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [flow.screen, route, readable]);

  const onSorted = useCallback(
    (summary: OutcomeSummary) => {
      dispatch({ type: 'sorted', summary });
    },
    [dispatch],
  );
  // Sort finds where to start by itself (no animation); moving on is a screen change.
  const onPlace = useCallback((at: SortAt) => {
    rawDispatch({ type: 'sort-at', at });
  }, []);
  const onMove = useCallback(
    (at: SortAt) => {
      dispatch({ type: 'sort-at', at });
    },
    [dispatch],
  );
  const back = useCallback(() => {
    const next = flowReducer(current.current.flow, { type: 'back' });
    dispatch({ type: 'back' });
    return isInSession(next);
  }, [dispatch]);

  // App lock (ADR 0009): nothing private renders until we know the lock state; Help now never waits.
  const gated = route !== 'help' && !readable;

  // The browser's Back steps back through a session instead of leaving the app (UX-2).
  useFlowHistory(!gated && welcomed === true && isInSession(flow), asked, back);

  const asking = useUnkeptWords(flow, route, gated, rawDispatch, rawNavigate);

  let screen;
  if (asking) {
    // The safety question is on its way: nothing else to look at or press until it is here (H-30).
    screen = <section className="screen" aria-busy="true" />;
  } else if (gated) {
    screen =
      lockStatus === 'locked' ? (
        <LockScreen
          onHelp={() => {
            navigate('help');
          }}
        />
      ) : noStorage ? (
        <StorageProblem onRetry={reload} />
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
            onSort={(entry) => {
              // One transition for both changes, so neither is skipped (QA-11); none at all into
              // the safety check, which never moves (UX-7).
              withViewTransition(
                () => {
                  rawDispatch({ type: 'resume', ...entry });
                  rawNavigate('flow');
                },
                { animate: !entry.needsSafetyCheck && !isPlainScreen(flow) },
              );
            }}
            onOpenData={() => {
              navigate('data');
            }}
            onLookBack={() => {
              navigate('look-back');
            }}
            onSafetyQuestion={(dumpId) => {
              // Words changed here get the same question as words put down (H-10): one still update.
              rawDispatch({ type: 'changed-in-history', dumpId });
              rawNavigate('flow');
            }}
            onPutDown={() => {
              withViewTransition(
                () => {
                  rawDispatch({ type: 'start-again' });
                  rawNavigate('flow');
                },
                { animate: !isPlainScreen(flow) },
              );
            }}
          />
        );
        break;
      case 'look-back':
        screen = (
          <LookBackScreen
            onBack={() => {
              navigate('history');
            }}
          />
        );
        break;
      case 'data':
        screen = (
          <DataScreen
            {...play}
            onErased={() => {
              // Whatever was open behind this screen is gone too.
              rawDispatch({ type: 'reset' });
            }}
          />
        );
        break;
      case 'play':
        screen =
          unsorted === undefined ? (
            <section className="screen" aria-busy="true" />
          ) : (
            <PlayScreen
              night={night}
              onDone={() => {
                // The same as Back, so no visit to it stays behind. Opened by its address: the start.
                if (window.history.state === null) navigate('flow');
                else window.history.back();
              }}
            />
          );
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
                quiet={quiet}
                {...(night ? {} : play)}
                checkInFrom={closedAt === null ? 0 : closedAt + OFFER_AGAIN_AFTER_MS}
                worryTime={worryTime}
                worryTimeNow={isWorryTimeNow(worryTime, clock)}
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
                  // One still update: Help now appears at once, with no transition (UX-7, QA-11).
                  rawDispatch({ type: 'went-to-help' });
                  rawNavigate('help');
                }}
                onSafe={() => {
                  const { fromHistory } = flow;
                  dispatch({ type: 'safe-to-continue' });
                  if (fromHistory) rawNavigate('history');
                }}
              />
            );
            break;
          case 'separate':
            screen = (
              <SeparateScreen
                dumpId={flow.dumpId}
                onSeparated={(needsCheck) => {
                  // Words typed on this screen get the same question as words put down (SEC2-4).
                  dispatch(
                    needsCheck
                      ? {
                          type: 'resume',
                          dumpId: flow.dumpId,
                          separated: true,
                          needsSafetyCheck: true,
                        }
                      : { type: 'separated' },
                  );
                }}
                onSaveWithoutSorting={(needsCheck) => {
                  dispatch({
                    type: 'saved-without-sorting',
                    dumpId: flow.dumpId,
                    needsSafetyCheck: needsCheck,
                  });
                }}
                onGone={() => {
                  dispatch({ type: 'start-again' });
                }}
              />
            );
            break;
          case 'sort':
            screen = (
              <SortScreen
                dumpId={flow.dumpId}
                at={flow.at}
                onPlace={onPlace}
                onMove={onMove}
                onBack={back}
                onLeave={() => {
                  dispatch({
                    type: 'saved-without-sorting',
                    dumpId: flow.dumpId,
                    needsSafetyCheck: false,
                  });
                }}
                onSorted={onSorted}
                mayPretend={!noPlay}
                onSafetyQuestion={() => {
                  // The same as words put down (H-10); once safe, sorting goes on where it was.
                  dispatch({
                    type: 'resume',
                    dumpId: flow.dumpId,
                    separated: true,
                    needsSafetyCheck: true,
                  });
                }}
                onGone={() => {
                  dispatch({ type: 'start-again' });
                }}
              />
            );
            break;
          case 'closed': {
            const { laterDumpId, sortedDumpId } = flow;
            screen = (
              <ClosedScreen
                summary={flow.summary}
                {...(night ? {} : play)}
                afterCrisis={flow.afterCrisis === true}
                quiet={quiet}
                offersSteps={!night}
                onAgain={() => {
                  setClosedAt(Date.now());
                  dispatch({ type: 'start-again' });
                }}
                {...(laterDumpId === undefined
                  ? {}
                  : {
                      onSortNow: () => {
                        dispatch({ type: 'sort-now', dumpId: laterDumpId });
                      },
                    })}
                {...(sortedDumpId === undefined ? {} : { sortedDumpId })}
              />
            );
            break;
          }
        }
        break;
    }

  // Help now, the safety check and the close after it stay plain: no glow, no update prompt.
  // An update can wait: it is no reason to interrupt anyone who is meeting the app or sorting.
  const busy = welcomed !== true || (route === 'flow' && isInSession(flow));
  const plain = route === 'help' || (route === 'flow' && !gated && isPlainScreen(flow));

  return (
    <div className="app">
      <AppHeader route={route} onNavigate={navigate} plain={plain} />
      <main id="main">
        <CrashGuard
          screen={`${route}/${flow.screen}`}
          fallback={(retry) =>
            route === 'help' ? (
              <HelpOnly
                onBack={() => {
                  navigate('flow');
                }}
              />
            ) : (
              <ProblemScreen
                onRetry={retry}
                onStart={() => {
                  // An open question waits at the start, unless it is what can't be drawn.
                  const stuck = route === 'flow' && flow.screen === 'safety-check';
                  rawDispatch({ type: stuck ? 'reset' : 'start-again' });
                  rawNavigate('flow');
                  retry();
                }}
              />
            )
          }
        >
          {screen}
        </CrashGuard>
      </main>
      <UpdatePrompt suppressed={plain || busy} />
    </div>
  );
}
