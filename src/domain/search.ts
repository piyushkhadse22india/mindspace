/** On-device search for History: case- and accent-insensitive, every word must match. */
export function normaliseForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function queryWords(query: string): string[] {
  return normaliseForSearch(query).split(' ').filter(Boolean);
}

/** True if every word of the query appears in at least one of the texts. */
export function matchesQuery(texts: readonly string[], words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const haystack = ` ${texts.map(normaliseForSearch).join(' ')} `;
  return words.every((w) => haystack.includes(w));
}
