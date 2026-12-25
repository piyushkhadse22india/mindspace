/** The first few words, so two entries made in the same minute still have different names. */
export function snippet(text: string, words = 5): string {
  const all = text.trim().split(/\s+/).filter(Boolean);
  const start = all.slice(0, words).join(' ');
  return all.length > words ? `${start}…` : start;
}
