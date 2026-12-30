import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createDictation,
  getRecognitionConstructor,
  type Dictation,
  type DictationError,
} from '../../lib/speech';

export function useDictation(onFinal: (text: string) => void) {
  const Ctor = useMemo(() => getRecognitionConstructor(), []);
  const [listening, setListening] = useState(false);
  const [starting, setStarting] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<DictationError | null>(null);
  const dictation = useRef<Dictation | null>(null);
  const onFinalRef = useRef(onFinal);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(
    () => () => {
      dictation.current?.dispose();
    },
    [],
  );

  const start = useCallback(() => {
    if (!Ctor) return;
    setError(null);
    dictation.current ??= createDictation(
      Ctor,
      {
        onFinal: (text) => {
          onFinalRef.current(text);
        },
        onInterim: setInterim,
        onListeningChange: setListening,
        onStartingChange: setStarting,
        onError: setError,
      },
      navigator.language || 'en-IN',
    );
    dictation.current.start();
  }, [Ctor]);

  const stop = useCallback(() => {
    dictation.current?.stop();
  }, []);

  return { supported: Boolean(Ctor), listening, starting, interim, error, start, stop };
}
