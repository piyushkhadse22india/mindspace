import { needsSafetyCheck } from '../../domain/safety';

/**
 * Saves words written in a step. When they call for the safety question, it is asked straight away
 * (H-10, H-30), even if saving failed: the question matters more than the words.
 * Resolves to whether the person can go on; rejects when saving failed and nothing was asked.
 */
export async function saveWords(
  words: string,
  save: () => Promise<void>,
  onSafetyQuestion: () => void,
): Promise<boolean> {
  const ask = needsSafetyCheck(words);
  try {
    await save();
  } catch (error) {
    if (!ask) throw error;
  }
  if (ask) onSafetyQuestion();
  return !ask;
}
