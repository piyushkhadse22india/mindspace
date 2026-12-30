import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { begin } from './seed';

/** Playing with the companion (PRD R28, ADR 0016). */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const pebble = (page: Page) => page.locator('.play-pebble');
const tall = (page: Page) =>
  pebble(page).evaluate((el) => Number((el as HTMLElement).style.getPropertyValue('--tall') || 1));

async function openPlay(page: Page) {
  await begin(page);
  await page.goto('./#play');
  await page.getByRole('heading', { name: /^Play with/ }).waitFor();
}

async function pull(page: Page, dx: number, dy: number) {
  const box = await pebble(page).boundingBox();
  if (!box) throw new Error('no pebble');
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.6];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
}

test('found by touching it, and Back returns to the words', async ({ page }) => {
  await begin(page);
  await page.getByRole('textbox').fill('The rent is due.');
  await button(page, /^Say hello/).click();
  await button(page, 'Play with me for a bit').click();
  await expect(page.getByRole('heading', { name: /^Play with/ })).toBeFocused();
  await expect(button(page, 'Help now')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('textbox')).toHaveValue('The rent is due.');
});

test('stretches with the finger, springs back past its shape, and is still again', async ({
  page,
}) => {
  await openPlay(page);
  await pull(page, 0, -140);
  expect(await tall(page)).toBeGreaterThan(1.35);
  const lowest = page.evaluate(
    () =>
      new Promise<number>((done) => {
        const el = document.querySelector<HTMLElement>('.play-pebble');
        let min = 9;
        const from = performance.now();
        const look = () => {
          min = Math.min(min, Number(el?.style.getPropertyValue('--tall') ?? 1));
          if (performance.now() - from < 1500) requestAnimationFrame(look);
          else done(min);
        };
        look();
      }),
  );
  await page.mouse.up();
  expect(await lowest).toBeLessThan(0.97);
  await expect.poll(() => tall(page)).toBe(1);
});

test('works without dragging and without a pointer', async ({ page }) => {
  await openPlay(page);
  await page.keyboard.press('Tab');
  await expect(pebble(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.play [role=status]')).toHaveText('Your companion giggles.');
  await button(page, 'Stretch').focus();
  await page.keyboard.press('Space');
  await expect.poll(() => tall(page)).toBeGreaterThan(1.2);
  await expect.poll(() => tall(page)).toBe(1);
  await page.getByRole('radio', { name: 'Leaf' }).check();
  await expect(page.locator('.play .companion-worn')).toHaveCount(1);
  await button(page, 'Done').press('Enter');
  await page.getByRole('textbox').waitFor();
  // It keeps it on wherever they meet, and after a reload.
  await page.reload();
  await expect(page.locator('.unload .companion-worn')).toHaveCount(1);
});

test('bubbles pop under a finger and never stay', async ({ page }) => {
  await openPlay(page);
  await button(page, 'Bubbles').click();
  const bubbles = page.locator('.play-bubble');
  await expect(bubbles).toHaveCount(4);
  await page.waitForTimeout(1200);
  const box = await bubbles.first().boundingBox();
  if (!box) throw new Error('no bubble');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(bubbles).toHaveCount(3);
  await expect(bubbles).toHaveCount(0, { timeout: 8000 });
});

for (const theme of ['dark', 'light']) {
  test(`accessible in ${theme}, and nothing sideways at 320 px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((t) => {
      localStorage.setItem('mindspace.appearance', t);
    }, theme);
    await openPlay(page);
    await button(page, 'Bubbles').click();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
    await page.setViewportSize({ width: 320, height: 568 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await button(page, 'Done').click();
  });
}

test('text at 200%: every word whole, nothing sideways', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium lets a test choose the text size');
  const client = await page.context().newCDPSession(page);
  await client.send('Page.enable');
  await client.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  await openPlay(page);
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 760 });
    const broken = await page.evaluate(() =>
      [...document.querySelectorAll('.play-toy, .play .pill span')]
        .filter((el) => {
          const words = document.createRange();
          words.selectNodeContents(el.lastChild ?? el);
          const box = el.getBoundingClientRect();
          const text = words.getBoundingClientRect();
          return (
            words.getClientRects().length > 1 || text.left < box.left || text.right > box.right
          );
        })
        .map((el) => el.textContent),
    );
    expect(broken, `cut or broken at ${String(width)}`).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});

test('reduced motion: its face answers, its body stays still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPlay(page);
  await pull(page, 40, -140);
  expect(await tall(page)).toBe(1);
  await page.mouse.up();
  await expect(page.locator('.play .companion')).toHaveAttribute('data-face', 'smile');
  await button(page, 'Bubbles').click();
  await page.locator('.play-toys').getByRole('button', { name: 'Tickle' }).click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
