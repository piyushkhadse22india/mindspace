import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import { NIGHT_ENDS_HOUR, NIGHT_STARTS_HOUR } from '../domain/night';
import { APPEARANCE_KEY, THEME_COLOR } from '../lib/appearance';

/**
 * What the page can do before any other file has arrived, or if none ever does (H-31, ADR 0018): the
 * right ground, light or dark, from the first frame, and after four seconds without the app, `.boot` in
 * index.html with somebody to call. A download that hangs is not one that fails: nothing here may wait
 * for another file, so both are written into the page, and the policy names them by their hash.
 */

/** Colours from global.css (a test compares them). The app is normally here long before four seconds. */
export const BOOT_STYLE = `
body { margin: 0; background: ${THEME_COLOR.dark}; }
:where(html.light) body { background: ${THEME_COLOR.light}; }
.boot {
  display: grid; gap: 12px; max-width: 34rem; margin: 0 auto; padding: 20vh 24px 0;
  color: #eef3f7; font: 1.0625rem/1.5 'Nunito Variable', system-ui, sans-serif;
  animation: boot-in 0s 4s both !important;
}
.boot svg { position: absolute; visibility: visible; }
.boot :is(h1, p, ul) { margin: 0; padding: 0; list-style: none; }
.boot h1 { font-size: 1.75rem; line-height: 1.2; }
.boot a {
  display: inline-flex; align-items: center; min-height: 44px; margin-right: 8px;
  color: #ff8f73; font-weight: 800;
}
html.light .boot { color: #14283b; }
html.light .boot a { color: #a93a1c; }
@keyframes boot-in { from { visibility: hidden; } }
`;

/**
 * Light or dark, by the same rule as src/lib/appearance.ts and src/main.tsx, which take over once they
 * are here. And a note of any stylesheet that fails before they are (src/lib/whenStyled.ts).
 */
export const BOOT_SCRIPT = `
(function () {
  try {
    var wants = localStorage.getItem('${APPEARANCE_KEY}'), hour = new Date().getHours();
    var light = wants === 'light' ||
      (wants === 'device' && matchMedia('(prefers-color-scheme: light)').matches);
    if (light && hour < ${String(NIGHT_STARTS_HOUR)} && hour >= ${String(NIGHT_ENDS_HOUR)})
      document.documentElement.classList.add('light');
  } catch (e) {}
  document.addEventListener('error', function (e) {
    if (e.target.rel === 'stylesheet') e.target.setAttribute('data-failed', '');
  }, true);
})();
`;

const hash = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
/** For the policy: these two, word for word, and nothing else written into the page. */
export const BOOT_HASHES = { style: hash(BOOT_STYLE), script: hash(BOOT_SCRIPT) } as const;

const STYLESHEET = /\s*<link rel="stylesheet"[^>]*>/g;

export function bootPlugin(): Plugin {
  return {
    name: 'mindspace-boot',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        // Below the start-up message, so that a stylesheet that hangs can't keep it from being drawn.
        // The app itself still waits for it (src/lib/whenStyled.ts).
        const sheets = html.match(STYLESHEET) ?? [];
        return {
          html: html
            .replace(STYLESHEET, '')
            .replace('</body>', () => `${sheets.join('').trimStart()}\n  </body>`),
          tags: [
            { tag: 'style', children: BOOT_STYLE, injectTo: 'head' },
            { tag: 'script', children: BOOT_SCRIPT, injectTo: 'head' },
          ],
        };
      },
    },
  };
}
