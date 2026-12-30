import AxeBuilder from '@axe-core/playwright';
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';

/**
 * The companion you can touch (R22, ADR 0014), in the real build with its Content Security Policy,
 * on a phone and on a desktop. Midday, so night mode never interferes.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

const pebble = (page: Page) => page.getByRole('button', { name: /^Say hello to / });
const face = (page: Page) => page.locator('.companion-touch .companion');

async function start(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('textbox', { name: /what’s on your mind/i })).toBeVisible();
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

/** A tap by finger where the project has touch, by mouse otherwise. */
async function touch(target: Locator, hasTouch: boolean) {
  if (hasTouch) await target.tap();
  else await target.click();
}

async function centre(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('not on screen');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** One finger moving in small steps, as real input that the browser may turn into a scroll. */
async function drag(cdp: CDPSession, from: { x: number; y: number }, dx: number, dy: number) {
  const at = (n: number) => [{ x: from.x + (dx * n) / 12, y: from.y + (dy * n) / 12 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let n = 1; n <= 12; n++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(n) });
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
}

test('Welcome: a large pebble says hello, and Start stays in reach', async ({ page, hasTouch }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  await page.goto('./');
  const heading = page.getByRole('heading', { name: 'Put down what’s on your mind.' });
  await expect(heading).toBeFocused();
  await expect(page.getByText('Stays on this device. No account.')).toBeVisible();
  await expect(page.getByText('Help now is always at the top.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start' })).toBeInViewport();
  expect((await pebble(page).boundingBox())?.width).toBeCloseTo(160, 0);
  await expectAccessible(page);

  await touch(pebble(page), hasTouch);
  await expect(face(page)).toHaveAttribute('data-face', 'smile');
  await expect(page.locator('.companion-touch + [aria-live="polite"]')).toHaveText(
    'Your companion smiles.',
  );
  await expect(face(page)).toHaveAttribute('data-face', 'rest');
  // Nothing it does needs a style or script that the policy blocks.
  expect(problems).toEqual([]);
});

test('Unload: touching it never takes the cursor out of the box', async ({ page, hasTouch }) => {
  await start(page);
  const box = page.getByRole('textbox');
  const writing = () => page.locator('.companion').getAttribute('data-look');
  await touch(box, hasTouch);
  await page.keyboard.type('Rent is');
  expect(await writing()).toBe('down');

  await touch(pebble(page), hasTouch);
  await expect(face(page)).toHaveAttribute('data-face', 'smile');
  await expect(box).toBeFocused();
  await page.keyboard.type(' due');
  await expect(box).toHaveValue('Rent is due');
  // It looks up again a moment after the last key.
  await expect.poll(writing, { timeout: 5000 }).toBeNull();
  await expectAccessible(page);
});

test('by keyboard: a visible ring, Enter and Space both say hello', async ({ page }) => {
  await start(page);
  // The screen opens on its heading, past the pebble: the next Tab is the box, not a toy.
  await expect(page.locator('h1')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(pebble(page)).toBeFocused();
  await expect(pebble(page)).toHaveCSS('outline-style', 'solid');
  await expect(pebble(page)).toHaveCSS('outline-color', 'rgb(169, 196, 255)');
  await page.keyboard.press('Enter');
  await expect(face(page)).toHaveAttribute('data-face', 'smile');
  await expect(pebble(page)).toHaveAttribute('data-pose', 'rest');
  await page.keyboard.press('Space');
  await expect(pebble(page)).toHaveAttribute('data-pose', 'blink');
  await expect(pebble(page)).toHaveAttribute('data-pose', 'rest');
});

test('many quick taps settle it instead of exciting it', async ({ page, hasTouch }) => {
  await start(page);
  for (let i = 0; i < 8; i++) await touch(pebble(page), hasTouch);
  await expect(pebble(page)).toHaveAttribute('data-settled', 'true');
  await expect(face(page)).toHaveAttribute('data-face', 'closed');
  await expect(pebble(page)).toHaveAttribute('data-pose', 'rest');
  await expect(face(page)).toHaveAttribute('data-face', 'closed');
});

test.describe('strokes', () => {
  // Short enough that Unload scrolls.
  test.use({ viewport: { width: 412, height: 420 } });

  test('by mouse: it leans while the button is down, and opens its eyes after', async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, 'the next test strokes by finger');
    await start(page);
    const { x, y } = await centre(pebble(page));
    await page.mouse.move(x - 20, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 4, { steps: 8 });
    await expect(pebble(page)).toHaveAttribute('data-pose', 'stroke');
    await expect(face(page)).toHaveAttribute('data-face', 'closed');
    await page.mouse.up();
    await expect(pebble(page)).toHaveAttribute('data-pose', 'rest');
    await expect(face(page)).toHaveAttribute('data-face', 'rest');
  });

  test('by finger: a sideways stroke leans; an up and down one scrolls the page', async ({
    page,
    hasTouch,
    browserName,
  }) => {
    test.skip(!hasTouch || browserName !== 'chromium', 'needs a finger that can be moved');
    await start(page);
    const scrolled = () => page.evaluate(() => window.scrollY);
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    const cdp = await page.context().newCDPSession(page);
    const from = await centre(pebble(page));

    await drag(cdp, { x: from.x - 20, y: from.y }, 70, 6);
    await expect(pebble(page)).toHaveAttribute('data-pose', 'stroke');
    await expect(face(page)).toHaveAttribute('data-face', 'closed');
    const lean = await pebble(page).evaluate((el) =>
      Number(el.style.getPropertyValue('--companion-lean')),
    );
    expect(lean).toBeGreaterThan(0);
    expect(lean).toBeLessThanOrEqual(4);
    expect(await scrolled()).toBe(0);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(face(page)).toHaveAttribute('data-face', 'rest');

    await drag(cdp, from, 0, -120);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(scrolled).toBeGreaterThan(40);
    await expect(face(page)).toHaveAttribute('data-face', 'rest');
  });
});

test('reduced motion: the face and the glow answer, and nothing moves', async ({
  page,
  hasTouch,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  const glow = () =>
    page.locator('.companion-flare').evaluate((el) => Number(getComputedStyle(el).opacity));
  await touch(pebble(page), hasTouch);
  await expect(face(page)).toHaveAttribute('data-face', 'smile');
  const seen = await page.evaluate(() => ({
    running: document.getAnimations().length,
    transforms: ['.companion-act', '.companion-squash', '.companion-body', '.companion-flare'].map(
      (part) => getComputedStyle(document.querySelector(part) as Element).transform,
    ),
    smiling: getComputedStyle(document.querySelector('.companion-eyes.smiling') as Element).opacity,
  }));
  expect(seen).toEqual({ running: 0, transforms: ['none', 'none', 'none', 'none'], smiling: '1' });
  expect(await glow()).toBeCloseTo(0.9);
});

test('Settings: name it, or switch touching off for a still drawing', async ({
  page,
  hasTouch,
}) => {
  await start(page);
  await page.goto('./#data');
  await page.getByRole('button', { name: /^Your companion/ }).click();
  await expect(page.getByText(/^This is the face that greets you\./)).toBeVisible();
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const field = page.getByRole('textbox', { name: 'Companion’s name' });
  await field.fill('Pebble');
  await save.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^Saved\. Pebble will say hello/)).toBeVisible();
  await expect(save).toBeFocused();
  await touch(page.getByRole('button', { name: 'Say hello to Pebble' }), hasTouch);
  await expect(face(page)).toHaveAttribute('data-face', 'smile');

  await page.getByRole('button', { name: /^Touch and vibration/ }).click();
  const comfort = page.getByRole('group', { name: 'Touch and vibration' });
  await expect(comfort.getByRole('checkbox', { name: 'Gentle vibration' })).not.toBeChecked();
  await expectAccessible(page);
  await comfort.getByRole('checkbox', { name: 'Touch the companion' }).uncheck();
  await expect(pebble(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Touch and vibration Off' })).toBeVisible();
  await expect(page.locator('.companion-intro .companion')).toBeVisible();

  // Remembered, everywhere: a still drawing outside the tab order.
  await page.goto('./');
  await page.reload();
  await expect(page.getByRole('heading', { name: /What’s on your mind/ })).toBeVisible();
  await expect(pebble(page)).toHaveCount(0);
  await expect(page.locator('.unload .companion')).toBeVisible();
  await expect(page.locator('.companion.animated')).toHaveCount(0);
  await page.getByRole('textbox').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Help now', exact: true })).toBeFocused();
});

test('Saved: press and hold breathes with you, and letting go ends it', async ({ page }) => {
  await start(page);
  await page.getByRole('textbox').fill('A long day.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Save without sorting' }).click();
  await expect(page.getByText('Rest a finger on me to breathe together.')).toBeVisible();
  // While one screen turns into the next, the browser shows pictures of them that take no touches.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => {
      const effect = a.effect as KeyframeEffect | null;
      return !effect?.pseudoElement?.startsWith('::view-transition');
    }),
  );
  const { x, y } = await centre(pebble(page));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(pebble(page)).toHaveAttribute('data-pose', 'breathe-in');
  await expect(face(page)).toHaveAttribute('data-face', 'closed');
  await expect(pebble(page)).toHaveAttribute('data-pose', 'breathe-out', { timeout: 6_000 });
  await page.mouse.up();
  await expect(pebble(page)).toHaveAttribute('data-pose', 'rest');
  await expect(face(page)).toHaveAttribute('data-face', 'rest');
});

test('never on Help now, the safety check, the close after it, or the lock screen', async ({
  page,
}) => {
  await start(page);
  await expect(pebble(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Help now', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  await expect(pebble(page)).toHaveCount(0);

  await page.goto('./#');
  await page.getByRole('textbox').fill('I keep thinking about suicide.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('heading', { name: 'Can I check something?' })).toBeVisible();
  await expect(pebble(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByRole('button', { name: 'Back to Mindspace' }).click();
  await expect(page.getByRole('heading', { name: 'Your words are saved.' })).toBeVisible();
  await expect(pebble(page)).toHaveCount(0);
  // Back at the start, still quiet: a calm face that doesn't play.
  await page.getByRole('button', { name: 'Back to the start' }).click();
  await expect(page.locator('.unload .companion')).toBeVisible();
  await expect(pebble(page)).toHaveCount(0);

  await page.goto('./#data');
  await page.getByRole('button', { name: /^App lock/ }).click();
  await page.getByLabel('New passcode', { exact: true }).fill('correct horse battery');
  await page.getByLabel('Type the new passcode again').fill('correct horse battery');
  await page.getByRole('button', { name: 'Turn on app lock' }).click();
  await expect(page.getByText(/^App lock is on\. You’ll need/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Lock now' }).click();
  await expect(page.getByRole('heading', { name: 'Mindspace is locked' })).toBeVisible();
  await expect(pebble(page)).toHaveCount(0);
  await expect(page.locator('main .companion.animated')).toHaveCount(0);
});
