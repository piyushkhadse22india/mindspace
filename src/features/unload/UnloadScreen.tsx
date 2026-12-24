import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { takeLaunchCapture } from '../../app/launchCapture';
import { loadDraft, saveDraft, saveDraftNow } from '../../data/drafts';
import { saveDump } from '../../data/dumps';
import { getCompanionName, hasVoiceConsent, recordVoiceConsent } from '../../data/settings';
import { appendCaptured, capturedFits } from '../../domain/capture';
import { unloadGreeting } from '../../domain/companion';
import { MAX_DUMP_LENGTH, validateDumpText, type DumpSource } from '../../domain/dump';
import { appendDictated, type DictationError } from '../../lib/speech';
import { Companion, type CompanionMood } from '../../components/Companion';
import { SpeechBubble } from '../../components/SpeechBubble';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { useDictation } from './useDictation';
import { PlanCheckIn } from './PlanCheckIn';
import { VoiceNotice } from './VoiceNotice';

const DRAFT_SAVE_DELAY_MS = 400;

const DICTATION_ERRORS: Record<DictationError, string> = {
  'not-allowed': 'Microphone access is off. You can turn it on in your browser settings, or type.',
  network: 'Voice needs an internet connection. You can keep typing.',
  unavailable: 'Voice isn’t working right now. You can keep typing.',
};

interface Props {
  onSaved: (dumpId: number, text: string) => void;
  /** Present when an earlier dump is waiting to be sorted. */
  onResume?: () => void;
  /** Night mode: capture only (spec M4). */
  night?: boolean;
}

export function UnloadScreen({ onSaved, onResume, night = false }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const hintId = useId();
  const questionId = useId();
  const companionName = useLiveQuery(getCompanionName, []);
  const greeting = unloadGreeting(companionName ?? null, night);
  const [text, setText] = useState('');
  const [typed, setTyped] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [showVoiceNotice, setShowVoiceNotice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Set while the plan check-in card is open (PRD R17); otherwise the usual mood.
  const [checkInMood, setCheckInMood] = useState<CompanionMood | null>(null);
  // Said once shared words land in the box (quick capture, ADR 0013).
  const [captureNote, setCaptureNote] = useState('');

  const onFinal = useCallback((dictated: string) => {
    setText((prev) => appendDictated(prev, dictated).slice(0, MAX_DUMP_LENGTH));
    setUsedVoice(true);
  }, []);
  const dictation = useDictation(onFinal);

  // Where focus goes after the next render (A11Y-2). The shortcut and the share target put the
  // cursor in the box, after the last word.
  const focusAfter = useRef<'notice' | 'mic' | 'text' | 'text-end' | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const micRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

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
        setText((current) => (current ? current : draft.text));
        setUsedVoice(draft.usedVoice);
      })
      .catch(() => {
        // Storage unavailable (e.g. private mode): carry on without the draft.
      })
      .finally(() => {
        if (cancelled) return;
        const capture = takeLaunchCapture();
        if (capture) {
          if (capture.text) {
            setText((current) => appendCaptured(current, capture.text));
            // Say so when some of it didn't fit: never let words go missing quietly (R3).
            setCaptureNote(
              capturedFits(textRef.current?.value || restored, capture.text)
                ? 'What you shared is in the box. Read it over, then put it down when you’re ready.'
                : 'Not all of what you shared fits. Put this down first, then share the rest.',
            );
          }
          focusAfter.current = 'text-end';
          setFocusTick((n) => n + 1);
        }
        setDraftLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Once "Put it down" is pressed, nothing may write the draft again: the save clears it for good
  // (UX-1). `latest` also gives the page-close handlers the newest words.
  const latest = useRef({ text, usedVoice, draftLoaded, submitted: false });
  useEffect(() => {
    latest.current = { ...latest.current, text, usedVoice, draftLoaded };
  }, [text, usedVoice, draftLoaded]);

  // Keep the draft on the device so nothing is lost if the app closes.
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!draftLoaded || latest.current.submitted) return;
    const timer = setTimeout(() => {
      draftTimer.current = null;
      if (!latest.current.submitted) saveDraft(text, usedVoice).catch(() => undefined);
    }, DRAFT_SAVE_DELAY_MS);
    draftTimer.current = timer;
    return () => {
      clearTimeout(timer);
    };
  }, [text, usedVoice, draftLoaded]);

  // Write the draft at once when this screen closes or the app is hidden, so the debounce above
  // can never lose the last few words. The page may close before an IndexedDB write finishes,
  // so a synchronous copy goes to localStorage too (only with the app lock off; QA-3).
  useEffect(() => {
    const flush = (sync: boolean) => {
      const { text: t, usedVoice: v, draftLoaded: loaded, submitted } = latest.current;
      if (!loaded || submitted) return;
      if (sync) saveDraftNow(t, v);
      saveDraft(t, v).catch(() => undefined);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush(true);
    };
    const onPageHide = () => {
      flush(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      flush(false);
    };
  }, []);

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

  return (
    <form className="screen unload" onSubmit={(e) => void submit(e)} aria-labelledby="unload-title">
      <div className="companion-row rise">
        <Companion mood={night ? 'calm' : (checkInMood ?? 'idle')} animated />
        <SpeechBubble className="unload-bubble">
          <h1 id="unload-title" ref={headingRef} tabIndex={-1}>
            {greeting && <span className="bubble-greeting">{greeting}</span>}
            {greeting && ' '}
            <span id={questionId}>
              {night ? 'Still up? What’s on your mind?' : 'What’s on your mind?'}
            </span>
          </h1>
          <p id={hintId} className="hint">
            {night
              ? 'It’s late. Put it down, and leave the sorting for the morning.'
              : 'Put it all down. It doesn’t need to make sense.'}
          </p>
        </SpeechBubble>
      </div>

      {/* Daytime only: at night Unload is capture-only (spec M4). */}
      {!night && <PlanCheckIn onMood={setCheckInMood} />}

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
          }}
        />
        <div className="dump-chips">
          <span className="chip">Saved only on this device</span>
        </div>
      </div>

      {/* Mounted before it has anything to say, so the note is announced (WCAG 4.1.3). */}
      <p className="hint live-slot capture-note" role="status">
        {captureNote}
      </p>
      {dictation.listening && (
        <p className="interim" aria-live="polite">
          {dictation.interim ? `Hearing: ${dictation.interim}` : 'Listening…'}
        </p>
      )}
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
            className="btn accent mic-btn"
            aria-pressed={dictation.listening}
            aria-label={dictation.listening ? 'Stop voice' : 'Speak'}
            onClick={() => {
              if (dictation.listening) dictation.stop();
              else void startVoice();
            }}
          >
            {dictation.listening ? (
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
  );
}
