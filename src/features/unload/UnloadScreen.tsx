import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { hasLaunchCapture, takeLaunchCapture } from '../../app/launchCapture';
import { onErasedElsewhere } from '../../data/appLock';
import { loadDraft, saveDraft, saveDraftNow } from '../../data/drafts';
import { saveDump } from '../../data/dumps';
import { getCompanionName, hasVoiceConsent, recordVoiceConsent } from '../../data/settings';
import { appendCaptured, capturedFits } from '../../domain/capture';
import { unloadGreeting } from '../../domain/companion';
import { MAX_DUMP_LENGTH, validateDumpText, type DumpSource } from '../../domain/dump';
import { appendDictated, type DictationError } from '../../lib/speech';
import { Companion, type CompanionMood } from '../../components/Companion';
import { SpeechBubble } from '../../components/SpeechBubble';
import { TouchCompanion } from '../../components/TouchCompanion';
import { needsSafetyCheck } from '../../domain/safety';
import { PlayInvite } from '../play/PlayInvite';
import { useScreenStart } from '../../lib/useScreenStart';
import { useDictation } from './useDictation';
import { PlanCheckIn, type Waiting } from './PlanCheckIn';
import { VoiceNotice } from './VoiceNotice';

const DRAFT_SAVE_DELAY_MS = 400;
/** The companion looks down at the words until this long after the last keystroke. */
const WRITING_PAUSE_MS = 2_000;

const DICTATION_ERRORS: Record<DictationError, string> = {
  'not-allowed': 'Microphone access is off. You can turn it on in your browser settings, or type.',
  network: 'Voice needs an internet connection. You can keep typing.',
  unavailable: 'Voice isn’t working right now. You can keep typing.',
};

const WORRY_HINTS: Record<Waiting, string> = {
  some: 'It’s your worry time. See what’s waiting below, or put down something new.',
  // Something is, but it isn't brought up here: no claim either way.
  kept: 'It’s your worry time. Anything new can go below.',
  none: 'It’s your worry time, and nothing is waiting. Anything new can go below.',
};

interface Props {
  onSaved: (dumpId: number, text: string) => void;
  /** Present when an earlier dump is waiting to be sorted. */
  onResume?: () => void;
  /** Night mode: capture only (spec M4). */
  night?: boolean;
  /**
   * The safety question came up since Mindspace was opened: no plan card, no greeting by name and
   * a calm face, so nothing breezy follows it (UX2-1).
   */
  quiet?: boolean;
  /** No plan card before this moment: never straight after closing a session (H-23). */
  checkInFrom?: number;
  /** The person's worry time in minutes after midnight, or null (PRD R26). */
  worryTime?: number | null;
  worryTimeNow?: boolean;
  /** Offered once the companion is touched (R28). Absent at night and once the safety question came up. */
  onPlay?: () => void;
}

export function UnloadScreen({
  onSaved,
  onResume,
  night = false,
  quiet = false,
  checkInFrom = 0,
  worryTime = null,
  worryTimeNow = false,
  onPlay,
}: Props) {
  const headingRef = useScreenStart();
  const hintId = useId();
  const questionId = useId();
  const companionName = useLiveQuery(() => getCompanionName().catch(() => null), []);
  const greeting = quiet ? null : unloadGreeting(companionName ?? null, night);
  const [text, setText] = useState('');
  const [typed, setTyped] = useState(false);
  const [writing, setWriting] = useState(false);
  // Touched, the companion offers to play; writing takes the offer back (R28).
  const [invited, setInvited] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [showVoiceNotice, setShowVoiceNotice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Set after a plan is marked done (PRD R17); otherwise the usual mood.
  const [checkInMood, setCheckInMood] = useState<CompanionMood | null>(null);
  // Said once shared words land in the box (quick capture, ADR 0013).
  const [captureNote, setCaptureNote] = useState('');
  // The box before shared words were added, while they can still be taken out in one tap.
  const [beforeShared, setBeforeShared] = useState<string | null>(null);
  // The shortcut or a share opened the app to write something: no plan card this time (UX2-11).
  const [openedToWrite] = useState(hasLaunchCapture);
  // Below the box, so it never moves it, and outside the form, so Enter on one of its choices can't
  // put the words down (UX2-2, QA2-3). Daytime only: at night Unload is capture-only.
  const offersPlans = !night && !quiet && !openedToWrite;
  // In worry time: what is waiting, or null until that is known.
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  // What the greeting says about it. Worry time starting or ending doesn't change the line while
  // there are words in the box: a longer one would push it down under someone who is writing.
  const worryNow = offersPlans && worryTimeNow ? waiting : null;
  const [worryHint, setWorryHint] = useState<Waiting | null>(null);
  if (worryHint !== worryNow && (text === '' || (worryHint !== null && worryNow !== null))) {
    setWorryHint(worryNow);
  }

  const onFinal = useCallback((dictated: string) => {
    setText((prev) => appendDictated(prev, dictated).slice(0, MAX_DUMP_LENGTH));
    setUsedVoice(true);
  }, []);
  const dictation = useDictation(onFinal);
  const voiceOn = dictation.listening || dictation.starting;

  // What the stored draft holds, as far as this page knows. Only words that differ from it are ever
  // written, so a page left open (another tab, or one brought back by the browser's Back) can't
  // put old words over newer ones, or bring back words already put down (UX-1, QA2-1).
  const stored = useRef({ text: '', usedVoice: false });
  // The newest words, for the page-close handlers.
  const latest = useRef({ text, usedVoice, draftLoaded, submitted: false });

  // Where focus goes after the next render (A11Y-2). The shortcut and the share target put the
  // cursor in the box, after the last word.
  const focusAfter = useRef<'notice' | 'mic' | 'text' | 'text-end' | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const micRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const writingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(writingTimer.current);
    },
    [],
  );
  const noteWriting = () => {
    setWriting(true);
    setInvited(false);
    clearTimeout(writingTimer.current);
    writingTimer.current = setTimeout(() => {
      setWriting(false);
    }, WRITING_PAUSE_MS);
  };

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Restore an unsent draft once, then add anything the shortcut or share target brought in.
  // Shared words go below the draft and are never saved as an entry: the person still presses
  // Put it down. This screen only shows once the app is unlocked, so they are stored sealed.
  useEffect(() => {
    let cancelled = false;
    let restored = '';
    loadDraft()
      .then((draft) => {
        if (cancelled || !draft) return;
        restored = draft.text;
        stored.current = { text: draft.text, usedVoice: draft.usedVoice };
        setText((current) => (current ? current : draft.text));
        setUsedVoice(draft.usedVoice);
      })
      .catch(() => {
        // Storage unavailable (e.g. private mode): carry on without the draft.
      })
      .then(async () => {
        if (cancelled) return;
        setDraftLoaded(true);
        const waiting = takeLaunchCapture();
        if (!waiting) return;
        const capture = await waiting;
        // Left the screen, or erased, while the words were on their way: they are gone.
        if (!mounted.current) return;
        const before = textRef.current?.value || restored;
        if (capture.lost) {
          setCaptureNote('What you shared didn’t arrive. Please share it again.');
        } else if (capture.text) {
          const after = appendCaptured(before, capture.text);
          setText(after);
          setBeforeShared(after === before ? null : before);
          // Say so when some of it didn't fit: never let words go missing quietly (R3).
          setCaptureNote(
            !capture.truncated && capturedFits(before, capture.text)
              ? 'Shared text is in the box. Add to it if you like, then put it down.'
              : 'Not all of the shared text fits. Put this down first, then share the rest.',
          );
        }
        focusAfter.current = 'text-end';
        setFocusTick((n) => n + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    latest.current = { ...latest.current, text, usedVoice, draftLoaded };
  }, [text, usedVoice, draftLoaded]);

  /** Writes the words on screen to the draft, unless it already holds them. */
  const writeDraft = useCallback((sync: boolean) => {
    const { text: t, usedVoice: v, draftLoaded: loaded, submitted } = latest.current;
    // Once "Put it down" is pressed nothing writes the draft again: the save clears it for good.
    if (!loaded || submitted) return;
    if (t === stored.current.text && v === stored.current.usedVoice) return;
    if (sync) saveDraftNow(t, v);
    saveDraft(t, v).then(
      () => {
        stored.current = { text: t, usedVoice: v };
      },
      () => undefined,
    );
  }, []);

  // Keep the draft on the device so nothing is lost if the app closes.
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!draftLoaded || latest.current.submitted) return;
    const timer = setTimeout(() => {
      draftTimer.current = null;
      writeDraft(false);
    }, DRAFT_SAVE_DELAY_MS);
    draftTimer.current = timer;
    return () => {
      clearTimeout(timer);
    };
  }, [text, usedVoice, draftLoaded, writeDraft]);

  // Everything was erased in another tab: drop the words here too, instead of writing them back,
  // which with the lock on would even store them in clear (SEC2-3).
  useEffect(
    () =>
      onErasedElsewhere(() => {
        if (draftTimer.current !== null) clearTimeout(draftTimer.current);
        stored.current = { text: '', usedVoice: false };
        latest.current = { ...latest.current, text: '', usedVoice: false };
        setText('');
        setUsedVoice(false);
        setCaptureNote('');
        setBeforeShared(null);
      }),
    [],
  );

  // Write the draft at once when this screen closes or the app is hidden, so the debounce above
  // can never lose the last few words. The page may close before an IndexedDB write finishes,
  // so a synchronous copy goes to localStorage too (only with the app lock off; QA-3).
  useEffect(() => {
    // Back in view: another tab, or a share that opened a new page, may have changed the draft or
    // put it down. Take the stored words, unless there are words here that aren't stored yet.
    const refresh = async () => {
      const untouched = () => {
        const { text: t, draftLoaded: loaded, submitted } = latest.current;
        return loaded && !submitted && t === stored.current.text;
      };
      if (!untouched()) return;
      const draft = await loadDraft();
      if (!untouched()) return;
      const next = { text: draft?.text ?? '', usedVoice: draft?.usedVoice ?? false };
      stored.current = next;
      setText(next.text);
      setUsedVoice(next.usedVoice);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') writeDraft(true);
      else refresh().catch(() => undefined);
    };
    const onPageHide = () => {
      writeDraft(true);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) refresh().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      writeDraft(false);
    };
  }, [writeDraft]);

  // The notice replaces the mic button and the mic comes back after it: move focus with them,
  // so it never falls to the page (A11Y-2).
  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === 'notice') document.getElementById('voice-notice-title')?.focus();
    else if (target === 'mic') micRef.current?.focus();
    else if (target === 'text') textRef.current?.focus();
    else if (target === 'text-end' && textRef.current) {
      const box = textRef.current;
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
      box.scrollTop = box.scrollHeight;
    }
  }, [showVoiceNotice, focusTick]);

  const startVoice = useCallback(async () => {
    const consented = await hasVoiceConsent().catch(() => false);
    if (consented) dictation.start();
    else {
      focusAfter.current = 'notice';
      setShowVoiceNotice(true);
    }
  }, [dictation]);

  const acceptVoice = async () => {
    focusAfter.current = 'mic';
    setShowVoiceNotice(false);
    await recordVoiceConsent().catch(() => undefined);
    dictation.start();
  };

  const source: DumpSource = usedVoice ? (typed ? 'mixed' : 'voice') : 'typed';
  const canSave = validateDumpText(text).ok && !saving;
  const nearLimit = text.length > MAX_DUMP_LENGTH * 0.9;

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave) return;
    dictation.stop();
    // Stop every draft write before saving, so none can land after the save clears the draft.
    latest.current.submitted = true;
    if (draftTimer.current !== null) clearTimeout(draftTimer.current);
    setSaving(true);
    setSaveError(null);
    try {
      const dumpId = await saveDump(text, source);
      onSaved(dumpId, text);
    } catch {
      latest.current.submitted = false;
      setSaveError('Couldn’t save just now. Your words are still here; please try again.');
      setSaving(false);
    }
  };

  // Not beside words that will bring the safety question (H-29).
  const mayPlay = onPlay !== undefined && !needsSafetyCheck(text);
  const offersPlay = invited && mayPlay;

  return (
    <section className="screen unload" aria-labelledby="unload-title">
      <div className="companion-row rise">
        {quiet ? (
          <Companion mood="calm" />
        ) : (
          <TouchCompanion
            mood={night ? 'calm' : (checkInMood ?? 'idle')}
            listening={writing || dictation.listening}
            {...(mayPlay
              ? {
                  onTouched: () => {
                    setInvited(true);
                  },
                }
              : {})}
          />
        )}
        <SpeechBubble className="unload-bubble">
          <h1 id="unload-title" ref={headingRef} tabIndex={-1}>
            {greeting && <span className="bubble-greeting">{greeting}</span>}
            {greeting && ' '}
            <span id={questionId}>
              {night ? 'Still up? What’s on your mind?' : 'What’s on your mind?'}
            </span>
          </h1>
          {/* The box is still described by it while the offer has its place. */}
          <p id={hintId} className={offersPlay ? 'visually-hidden' : 'hint'}>
            {night
              ? 'It’s late. Put it down, and leave the sorting for the morning.'
              : worryHint
                ? WORRY_HINTS[worryHint]
                : 'Put it all down. It doesn’t need to make sense.'}
          </p>
          {offersPlay && <PlayInvite onPlay={onPlay} />}
        </SpeechBubble>
      </div>

      <form className="unload-form" onSubmit={(e) => void submit(e)}>
        <div className="dump-card">
          <textarea
            ref={textRef}
            id="dump-text"
            className="dump"
            value={text}
            maxLength={MAX_DUMP_LENGTH}
            aria-labelledby={questionId}
            aria-describedby={hintId}
            placeholder="Start anywhere…"
            autoComplete="off"
            spellCheck
            onChange={(e) => {
              setText(e.target.value);
              setTyped(true);
              noteWriting();
              setBeforeShared(null);
              setCaptureNote('');
            }}
          />
          <div className="dump-chips">
            <span className="chip">Saved only on this device</span>
          </div>
        </div>

        {/* Mounted before it has anything to say, so the note is announced (WCAG 4.1.3). */}
        <div className="capture-row">
          <p className="hint live-slot capture-note" role="status">
            {captureNote}
          </p>
          {beforeShared !== null && (
            <button
              type="button"
              className="btn small"
              onClick={() => {
                setText(beforeShared);
                setBeforeShared(null);
                setCaptureNote('Taken out.');
                textRef.current?.focus();
              }}
            >
              Take it out
            </button>
          )}
        </div>
        {/* Always there, so that its first words are announced too (A11Y-7). */}
        <p className="interim" aria-live="polite">
          {!voiceOn
            ? ''
            : !dictation.listening
              ? 'Starting… If your browser asks for the microphone, allow it.'
              : dictation.interim
                ? `Hearing: ${dictation.interim}`
                : 'Listening…'}
        </p>
        {nearLimit && (
          <p className="hint" aria-live="polite">
            {MAX_DUMP_LENGTH - text.length} characters left in this one.
          </p>
        )}
        {dictation.error && (
          <p className="error" role="alert">
            {DICTATION_ERRORS[dictation.error]}
          </p>
        )}
        {saveError && (
          <p className="error" role="alert">
            {saveError}
          </p>
        )}

        {showVoiceNotice && (
          <VoiceNotice
            onAccept={() => void acceptVoice()}
            onDecline={() => {
              focusAfter.current = 'text';
              setShowVoiceNotice(false);
            }}
          />
        )}

        <div className="unload-actions">
          {dictation.supported && !showVoiceNotice && (
            <button
              ref={micRef}
              type="button"
              // Its name says what it does now, so it isn't a toggle button as well (A11Y-16).
              className={voiceOn ? 'btn accent mic-btn on' : 'btn accent mic-btn'}
              aria-label={voiceOn ? 'Stop voice' : 'Speak'}
              onClick={() => {
                if (voiceOn) dictation.stop();
                else void startVoice();
              }}
            >
              {voiceOn ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                </svg>
              )}
            </button>
          )}
          <button type="submit" className="btn primary" disabled={!canSave}>
            {saving ? 'Saving…' : 'Put it down'}
          </button>
        </div>
        {onResume && !night && (
          <button type="button" className="btn link" onClick={onResume}>
            Sort what you put down earlier
          </button>
        )}
      </form>

      {offersPlans && (
        <PlanCheckIn
          onMood={setCheckInMood}
          from={checkInFrom}
          worryTime={worryTime}
          worryTimeNow={worryTimeNow}
          onWaiting={setWaiting}
        />
      )}
    </section>
  );
}
