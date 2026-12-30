import { expect, test, type Page } from '@playwright/test';

/**
 * Each way out has its own light behind it (ui-upgrade.md, R23). It must never cost anyone a
 * word: every text on these screens keeps 4.5:1 against the pixels really painted under it, in the
 * dark, night and light colours.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
});

const light = (page: Page) => page.locator('.glow-backdrop');

/** The lowest contrast of each text on screen, measured on a screenshot without the text. */
async function lowContrast(page: Page): Promise<string[]> {
  const texts = await page.evaluate(() => {
    // Hidden, disabled, or already gone (the leaf that has drifted off is fully transparent).
    const SKIP = '.visually-hidden, script, noscript, :disabled, .leaf.away';
    const found: { text: string; color: string; x: number; y: number; w: number; h: number }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      const text = node.textContent?.trim();
      if (!el || !text || el.closest(SKIP)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        const box = { x: r.x, y: r.y, w: r.width, h: r.height };
        if (r.width < 2 || r.top < 0 || r.bottom > innerHeight) continue;
        found.push({ text, color: getComputedStyle(el).color, ...box });
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el instanceof HTMLElement) el.style.setProperty('color', 'transparent', 'important');
    }
    return found;
  });
  const png = (await page.screenshot({ scale: 'css' })).toString('base64');
  const low = await page.evaluate(
    async ({ png: data, texts: items }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      ctx.drawImage(bitmap, 0, 0);
      const channel = (v: number) =>
        v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
      const luminance = (r: number, g: number, b: number) =>
        0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      return items.flatMap((t) => {
        const [r = 0, g = 0, b = 0] = (t.color.match(/[\d.]+/g) ?? []).map(Number);
        const ink = luminance(r, g, b);
        const { data: px } = ctx.getImageData(t.x, t.y, Math.ceil(t.w), Math.ceil(t.h));
        let worst = 21;
        for (let i = 0; i < px.length; i += 4) {
          const ground = luminance(px[i] ?? 0, px[i + 1] ?? 0, px[i + 2] ?? 0);
          const [hi, lo] = ink > ground ? [ink, ground] : [ground, ink];
          worst = Math.min(worst, (hi + 0.05) / (lo + 0.05));
        }
        return worst < 4.5 ? [`${worst.toFixed(2)} ${t.text}`] : [];
      });
    },
    { png, texts },
  );
  expect(texts.length, 'found the texts').toBeGreaterThan(5);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el instanceof HTMLElement) el.style.removeProperty('color');
    }
  });
  return low;
}

async function expectReadable(page: Page, where: string) {
  for (const theme of ['dark', 'night', 'light']) {
    await page.evaluate((name) => {
      document.documentElement.classList.toggle('night', name === 'night');
      document.documentElement.classList.toggle('light', name === 'light');
    }, theme);
    // Asked again for a moment: a slow machine may still be drawing the page.
    await expect.poll(() => lowContrast(page), { message: `${where}, ${theme}` }).toEqual([]);
  }
  await page.evaluate(() => {
    document.documentElement.classList.remove('night', 'light');
  });
}

test('the usual corner light never costs a word either', async ({ page }) => {
  for (const [width, height] of [
    [320, 640],
    [412, 915],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./#history');
    await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
    await expectReadable(page, `History at ${String(width)}`);
    await page.goto('./#data');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expectReadable(page, `Settings at ${String(width)}`);
  }
  await page.goto('./#');
  await page.getByRole('textbox').fill('A worry about next week. Another about today.');
  await expectReadable(page, 'Unload');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('button', { name: 'Edit thought 2' })).toBeVisible();
  await expectReadable(page, 'Separate');
  await page.getByRole('button', { name: 'Looks right' }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Now', exact: true }).click();
  await page.getByRole('button', { name: 'Act on it' }).click();
  await page.getByRole('button', { name: 'Skip this step' }).click();
  await expect(page.getByRole('button', { name: 'Back to the previous thought' })).toBeVisible();
  await expectReadable(page, 'the second thought');
});

const WAYS = [
  { way: 'act', answers: ['Yes', 'Now'], action: 'Act on it' },
  { way: 'plan', answers: ['Yes', 'Later'], action: 'Plan it' },
  { way: 'soothe', answers: ['No', 'Strong'], action: 'Soothe first' },
  { way: 'release', answers: ['No', 'Manageable'], action: 'Release it' },
] as const;

for (const { way, answers, action } of WAYS) {
  test(`${way}: its own light, and every word readable on it by day and night`, async ({
    page,
  }) => {
    await page.getByRole('textbox').fill('A worry about next week.');
    await page.getByRole('button', { name: 'Put it down' }).click();
    await page.getByRole('button', { name: 'Looks right' }).click();
    await expect(light(page)).toHaveAttribute('data-tone', 'amber');
    for (const name of answers) await page.getByRole('radio', { name, exact: true }).click();
    await expect(light(page)).toHaveAttribute('data-tone', way);
    await expectReadable(page, `${way} suggestion`);

    await page.getByRole('button', { name: action }).click();
    await expect(page.locator('#respond-title')).toBeFocused();
    await expect(light(page)).toHaveAttribute('data-tone', way);
    await expectReadable(page, `${way} step`);

    if (way === 'soothe') {
      await page.getByRole('button', { name: 'Not sure' }).click();
      await expectReadable(page, 'the two choices');
      await page.getByRole('button', { name: 'Breathe for a minute' }).click();
      await expectReadable(page, 'breathing');
      await page.getByRole('button', { name: 'Stop' }).click();
      await page.getByRole('button', { name: 'Notice what’s around you' }).click();
      await expectReadable(page, 'noticing');
    }
    if (way === 'release') {
      await page.getByRole('button', { name: 'Release it' }).click();
      await expect(page.getByText('Off it goes.')).toBeVisible();
      await expectReadable(page, 'released');
    }

    // Help now has no light at all; coming back brings it back.
    await page.getByRole('button', { name: 'Help now' }).click();
    await expect(light(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to Mindspace' }).click();
    await expect(light(page)).toHaveAttribute('data-tone', way);
  });
}
