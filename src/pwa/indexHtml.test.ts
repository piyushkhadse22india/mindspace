import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// QA-14: one dark theme, so the browser chrome and status bar match the night ground (--bg).
describe('index.html', () => {
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

  it('has a single dark theme colour that matches --bg', () => {
    const themes = [...html.matchAll(/<meta name="theme-color" content="([^"]+)"/g)];
    expect(themes.map((m) => m[1])).toEqual(['#0f2233']);
    const css = readFileSync(resolve(process.cwd(), 'src/styles/global.css'), 'utf8');
    expect(css).toMatch(/--bg: #0f2233;/);
  });

  it('declares the dark colour scheme before the CSS loads', () => {
    expect(html).toContain('<meta name="color-scheme" content="dark" />');
  });
});
