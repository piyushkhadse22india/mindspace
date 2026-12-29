import { normaliseDumpText } from '../../domain/dump';
import { MAX_STEP_LENGTH } from '../../domain/feelings';

const over = (words: string) => normaliseDumpText(words).length - MAX_STEP_LENGTH;

/** Pasted words are never cut silently: they stay, and the step says that they don't fit. */
export const isTooLong = (words: string): boolean => over(words) > 0;

/** Always mounted, so the message is announced when it appears. */
export function TooLong({ id, words }: { id: string; words: string }) {
  const extra = over(words);
  return (
    <p id={id} className={extra > 0 ? 'error' : 'visually-hidden'} role="status">
      {extra > 0 ? `That’s ${String(extra)} characters too long. A sentence or two is enough.` : ''}
    </p>
  );
}
