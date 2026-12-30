import { needsSafetyCheck } from '../../domain/safety';

/** How long the safety question waits for the words to be saved. Storage normally takes a few ms. */
export const ASK_WITHIN_MS = 500;

let landing: Promise<unknown> = Promise.resolve();

/** Settles once all that `saveWords` was given is in storage, or couldn't be saved. */
export const wordsLanded = (): Promise<unknown> => landing;

/**
 * Saves words written in a step. When they call for the safety question, it is asked straight away
 * (H-10, H-30), even if saving failed or storage doesn't answer: the question matters more than the
 * words. A moment is left for saving, because the question says that they are saved.
 * Resolves to whether the person can go on; rejects when saving failed and nothing was asked.
 */
export async function saveWords(
  words: string,
  save: () => Promise<void>,
  onSafetyQuestion: () => void,
): Promise<boolean> {
  if (!needsSafetyCheck(words)) {
    await save();
    return true;
  }
  const saving = save().catch(() => undefined);
  landing = Promise.all([landing, saving]);
  let late: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    saving,
    new Promise<void>((resolve) => {
      late = setTimeout(resolve, ASK_WITHIN_MS);
    }),
  ]);
  clearTimeout(late);
  onSafetyQuestion();
  return false;
}
