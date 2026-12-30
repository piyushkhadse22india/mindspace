import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONTENT_SECURITY_POLICY } from '../../vite.config';
import { isNight } from '../domain/night';
import { APPEARANCE_KEY, showLight } from '../lib/appearance';
import { BOOT_SCRIPT, BOOT_STYLE, bootPlugin } from './boot';

/** What is written into the page itself, for when nothing else arrives (REV8-1, H-31). */
const sha = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
const css = readFileSync('src/styles/global.css', 'utf8');
const block = (selector: string) =>
  css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)));
const token = (selector: string, name: string) =>
  new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block(selector))?.[1];

function built(html: string) {
  const { transformIndexHtml } = bootPlugin();
  const { handler } = transformIndexHtml as unknown as {
    handler: (html: string) => { html: string; tags: { tag: string; children: string }[] };
  };
  return handler(html);
}

describe('the start of the page', () => {
  it('is allowed by the policy word for word, and nothing else written into the page is', () => {
    const [script = '', style = ''] = ['script-src', 'style-src'].map(
      (name) => CONTENT_SECURITY_POLICY.split('; ').find((d) => d.startsWith(name)) ?? '',
    );
    expect(script).toBe(`script-src 'self' ${sha(BOOT_SCRIPT)}`);
    expect(style).toBe(`style-src 'self' ${sha(BOOT_STYLE)}`);
    const { tags } = built('<head></head><body></body>');
    expect(tags.map((t) => [t.tag, t.children])).toEqual([
      ['style', BOOT_STYLE],
      ['script', BOOT_SCRIPT],
    ]);
  });

  it('draws the message without waiting for a stylesheet', () => {
    const sheet = '<link rel="stylesheet" crossorigin href="/assets/a.css">';
    const { html } = built(`<head>\n    ${sheet}\n  </head><body><div id="app"></div></body>`);
    expect(html.split(sheet)).toHaveLength(2);
    expect(html.indexOf(sheet)).toBeGreaterThan(html.indexOf('id="app"'));
    // Nor may anything else ask the browser to wait (`blocking="render"`).
    expect(html).not.toContain('blocking');
  });

  it('notes a stylesheet that failed before the app was there to hear it', () => {
    new Script(BOOT_SCRIPT).runInNewContext({ localStorage, matchMedia: vi.fn(), document, Date });
    const [link, image] = [document.createElement('link'), document.createElement('img')];
    link.rel = 'stylesheet';
    document.body.append(link, image);
    for (const el of [link, image]) el.dispatchEvent(new Event('error'));
    expect(link.dataset.failed).toBe('');
    expect(image.dataset.failed).toBeUndefined();
    link.remove();
    image.remove();
  });

  it('has the colours of the app', () => {
    const light = 'html.light:not(.night) {';
    expect(BOOT_STYLE).toContain(
      `\nbody { margin: 0; background: ${token(':root {', 'bg') ?? '?'}; }`,
    );
    expect(BOOT_STYLE).toContain(
      `:where(html.light) body { background: ${token(light, 'bg') ?? '?'}; }`,
    );
    expect(BOOT_STYLE).toContain(`color: ${token(':root {', 'ink') ?? '?'};`);
    expect(BOOT_STYLE).toContain(`color: ${token(':root {', 'help') ?? '?'};`);
    expect(BOOT_STYLE).toContain(`html.light .boot { color: ${token(light, 'ink') ?? '?'}; }`);
    expect(BOOT_STYLE).toContain(
      `html.light .boot a { color: ${token(light, 'help-ink') ?? '?'}; }`,
    );
  });
});

describe('light or dark before the app is here', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
    showLight(false);
    localStorage.clear();
  });
  const isLight = () => document.documentElement.classList.contains('light');
  const choices = [null, 'dark', 'light', 'device', 'nonsense'];
  const hours = [0, 5, 6, 12, 21, 22, 23];

  it.each(choices)('is what the app itself then shows: %s', async (choice) => {
    for (const deviceIsLight of [true, false]) {
      for (const hour of hours) {
        localStorage.clear();
        if (choice !== null) localStorage.setItem(APPEARANCE_KEY, choice);
        const now = new Date(2026, 11, 16, hour, 30);
        vi.stubGlobal('matchMedia', () => ({ matches: deviceIsLight }));
        showLight(false);
        class Then extends Date {
          constructor() {
            super(now.getTime());
          }
        }
        new Script(BOOT_SCRIPT).runInNewContext({ localStorage, matchMedia, document, Date: Then });
        const early = isLight();
        // The rule of main.tsx, read afresh as on a new page.
        vi.resetModules();
        const { wantsLight } = await import('../lib/appearance');
        expect(early, `${String(choice)} ${String(deviceIsLight)} ${String(hour)}`).toBe(
          wantsLight() && !isNight(now, 'auto'),
        );
      }
    }
  });

  it('is dark where storage is blocked', () => {
    const blocked = {
      get localStorage(): Storage {
        throw new Error('blocked');
      },
      document,
    };
    new Script(BOOT_SCRIPT).runInNewContext(blocked);
    expect(isLight()).toBe(false);
  });
});
