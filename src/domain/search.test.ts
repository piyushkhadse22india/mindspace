import { describe, expect, it } from 'vitest';
import { matchesQuery, normaliseForSearch, queryWords } from './search';

describe('search', () => {
  it('ignores case, accents, apostrophes and punctuation', () => {
    expect(normaliseForSearch('Café — DON’T panic!')).toBe('cafe dont panic');
  });

  it('needs every word somewhere across the texts', () => {
    const texts = ['Presentation on Monday', 'Plan: open the slides'];
    expect(matchesQuery(texts, queryWords('monday SLIDES'))).toBe(true);
    expect(matchesQuery(texts, queryWords('monday rent'))).toBe(false);
  });

  it('matches word starts and parts, and everything for an empty query', () => {
    expect(matchesQuery(['presentation'], queryWords('present'))).toBe(true);
    expect(matchesQuery(['anything'], queryWords('   '))).toBe(true);
  });
});
