/**
 * Thin wrapper over the Web Speech API's SpeechRecognition.
 *
 * Privacy: Chrome sends the audio to Google's speech service and Safari to Apple's.
 * Mindspace never receives audio; the UI must show the voice notice before first use.
 */

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly [index: number]: RecognitionAlternative | undefined;
}
interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface RecognitionErrorEvent {
  error: string;
}

export interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type RecognitionConstructor = new () => Recognition;

export function getRecognitionConstructor(
  scope: object = globalThis,
): RecognitionConstructor | undefined {
  const s = scope as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return s.SpeechRecognition ?? s.webkitSpeechRecognition;
}

export type DictationError = 'not-allowed' | 'network' | 'unavailable';

export interface DictationHandlers {
  onFinal: (text: string) => void;
  onInterim: (text: string) => void;
  onListeningChange: (listening: boolean) => void;
  /** Asked to start, but not listening yet: the browser may be asking for the microphone. */
  onStartingChange: (starting: boolean) => void;
  onError: (error: DictationError) => void;
}

export interface Dictation {
  start(): void;
  stop(): void;
  dispose(): void;
}

export function mapRecognitionError(code: string): DictationError | null {
  switch (code) {
    case 'no-speech':
    case 'aborted':
      return null; // Normal: a pause, or we stopped it.
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed';
    case 'network':
      return 'network';
    default:
      return 'unavailable';
  }
}

/** Some browsers never start and never say so (QA-16). Long enough to answer a permission prompt. */
export const START_TIMEOUT_MS = 20_000;

export function createDictation(
  Ctor: RecognitionConstructor,
  handlers: DictationHandlers,
  lang: string,
): Dictation {
  const rec = new Ctor();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = lang;

  // Browsers end recognition after a pause; restart until the person taps stop.
  let wanted = false;
  let active = false;
  // Asked to start, and not ended yet: starting it again before that would fail.
  let running = false;
  let starting: ReturnType<typeof setTimeout> | undefined;

  const started = () => {
    if (starting === undefined) return;
    clearTimeout(starting);
    starting = undefined;
    handlers.onStartingChange(false);
  };

  rec.onstart = () => {
    started();
    // Allowed only after the person stopped it, or after we gave up: never listen unasked.
    if (!wanted) {
      rec.abort();
      return;
    }
    active = true;
    handlers.onListeningChange(true);
  };

  rec.onresult = (event) => {
    let finalText = '';
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result?.[0]?.transcript ?? '';
      if (result?.isFinal) finalText += transcript;
      else interim += transcript;
    }
    if (finalText) handlers.onFinal(finalText.trim());
    handlers.onInterim(interim.trim());
  };

  rec.onerror = (event) => {
    const error = mapRecognitionError(event.error);
    if (!error) return;
    started();
    wanted = false;
    handlers.onError(error);
  };

  const begin = () => {
    rec.start();
    running = true;
  };

  rec.onend = () => {
    active = false;
    running = false;
    handlers.onInterim('');
    if (wanted) {
      // Ended before it had started, without a word why, or stopped and wanted again meanwhile:
      // once more, while there is still time.
      try {
        begin();
        return;
      } catch {
        wanted = false;
      }
    }
    handlers.onListeningChange(false);
  };

  return {
    start() {
      wanted = true;
      if (active || starting !== undefined) return;
      starting = setTimeout(() => {
        started();
        wanted = false;
        rec.abort();
        handlers.onError('unavailable');
      }, START_TIMEOUT_MS);
      handlers.onStartingChange(true);
      // Still ending from before: its end starts it again.
      if (running) return;
      try {
        begin();
      } catch {
        started();
        wanted = false;
        handlers.onError('unavailable');
      }
    },
    stop() {
      started();
      wanted = false;
      rec.stop();
    },
    dispose() {
      wanted = false;
      clearTimeout(starting);
      rec.onresult = rec.onerror = rec.onend = rec.onstart = null;
      rec.abort();
    },
  };
}

/** Joins dictated text onto what is already typed, with a single space or newline between. */
export function appendDictated(existing: string, dictated: string): string {
  if (!dictated) return existing;
  if (!existing) return dictated;
  return /\s$/.test(existing) ? existing + dictated : `${existing} ${dictated}`;
}
