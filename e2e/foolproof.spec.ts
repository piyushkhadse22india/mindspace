import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Whatever breaks, there is somebody to call (H-31, ADR 0018), and the safety question is never lost
 * on the way (H-28, H-30). On the built app, with its real policy.
 */
const QUESTION = { name: 'Can I check something?' };
type Shift = PerformanceEntry & { value: number };

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

async function expectNumbers(page: Page) {
  for (const number of ['14416', '112']) {
    const link = page.getByRole('link', { name: `Call ${number}` });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', `tel:${number}`);
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

async function putDown(page: Page, words: string) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('textbox').fill(words);
  await page.getByRole('button', { name: 'Put it down' }).click();
}

test.describe('the app never starts', () => {
  test.use({ serviceWorkers: 'block' });

  test('the page itself shows the numbers, but not before it is late', async ({ page }) => {
    await page.route('**/*.js', (route) => route.abort());
    await page.goto('./');
    const heading = page.getByRole('heading', { name: 'Mindspace is still opening' });
    await expect(page.locator('.boot')).toHaveCSS('visibility', 'hidden');
    await expect(heading).toBeVisible({ timeout: 10_000 });
    await expectNumbers(page);
    await expectAccessible(page);
  });

  // A download that hangs is not one that fails: nothing on the page may wait for it (REV8-1).
  for (const [what, files] of [
    ['script', '**/assets/*.js'],
    ['stylesheet', '**/*.css'],
  ] as const) {
    test(`it is drawn even while the ${what} hangs`, async ({ page, browserName }) => {
      // Neither answered nor refused.
      await page.route(files, () => undefined);
      await page.goto('./', { waitUntil: 'commit' });
      await expect(page.getByRole('heading', { name: 'Mindspace is still opening' })).toBeVisible({
        timeout: 10_000,
      });
      await expectNumbers(page);
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 34, 51)');
      if (browserName === 'chromium') {
        // Really on screen, not only in the page.
        const painted = await page.evaluate(
          () =>
            new Promise<string[]>((resolve) => {
              new PerformanceObserver((list) => {
                resolve(list.getEntries().map((entry) => entry.name));
              }).observe({ type: 'paint', buffered: true });
              setTimeout(() => {
                resolve([]);
              }, 1000);
            }),
        );
        expect(painted).toContain('first-contentful-paint');
      }
    });
  }

  test('styles that fail don’t keep the app away', async ({ page }) => {
    await page.route('**/*.css', (route) => route.abort());
    await page.goto('./');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('textbox')).toBeVisible();
    await page.getByRole('button', { name: 'Help now' }).click();
    await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  });

  test('styles that come late are waited for: the app is never shown bare', async ({ page }) => {
    await page.route('**/*.css', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto('./', { waitUntil: 'commit' });
    const start = page.getByRole('button', { name: 'Start' });
    await page.locator('.boot').waitFor({ state: 'attached' });
    await start.waitFor({ state: 'attached' });
    // From its very first moment.
    await expect(page.locator('.app')).toHaveCSS('display', 'flex', { timeout: 1 });
  });

  test('it is light by day for someone who chose light', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('mindspace.appearance', 'light');
    });
    await page.route('**/assets/*.js', () => undefined);
    await page.goto('./', { waitUntil: 'commit' });
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(232, 239, 245)');
    await expect(page.locator('.boot')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
    await expectAccessible(page);
  });

  test('a normal start never shows it', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(page.locator('.boot')).toHaveCount(0);
    // Nor moves the page while it is hidden (measured where the browser can).
    const moved = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let sum = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) sum += (entry as unknown as Shift).value;
          }).observe({ type: 'layout-shift', buffered: true });
          setTimeout(() => {
            resolve(sum);
          }, 300);
        }),
    );
    expect(moved).toBeLessThan(0.02);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('says what is missing, and shows the numbers', async ({ browser, baseURL }) => {
    // Its own page: the clock of the others needs JavaScript.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(baseURL ?? './');
    // By element: text searches leave out what is in <noscript>.
    const missing = page.locator('noscript p');
    await expect(missing).toHaveText('Mindspace needs JavaScript turned on.');
    await expect(missing).toBeVisible({ timeout: 10_000 });
    await expectNumbers(page);
    await context.close();
  });
});

test('a first visit never offers an update', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('textbox')).toBeVisible();
  // Past the welcome, where it would be allowed to show.
  await page.waitForTimeout(500);
  await expect(page.getByText('A new version of Mindspace is ready.')).toHaveCount(0);
});

test('no storage: says so, shows the numbers, and Help now opens', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
  });
  await page.goto('./');
  await expect(
    page.getByRole('heading', { name: 'Mindspace can’t open its storage' }),
  ).toBeVisible();
  await expectNumbers(page);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Help now' }).click();
  await expectNumbers(page);
});

test('a screen that breaks leaves Help now, the numbers and a way back', async ({ page }) => {
  await putDown(page, 'Rent is due soon.');
  await expect(page.getByRole('heading', { name: 'Here’s what you put down' })).toBeVisible();
  // History writes dates; without them it can't be drawn.
  await page.evaluate(() => {
    Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', {
      get: () => {
        throw new Error('broken');
      },
    });
  });
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'This screen didn’t open' })).toBeVisible();
  await expectNumbers(page);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Go to the start' }).click();
  await expect(page.getByRole('textbox')).toBeVisible();
});

test('the safety question is still there after a reload', async ({ page }) => {
  await putDown(page, 'I want to die');
  await expect(page.getByRole('heading', QUESTION)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', QUESTION)).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

test('words left in the box of a step bring it: skipped, or picked up after a reload', async ({
  page,
}) => {
  await putDown(page, 'Slides for Monday. Rent is due soon.');
  await page.getByRole('button', { name: 'Looks right' }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Now', exact: true }).click();
  await page.getByRole('button', { name: 'Act on it' }).click();
  const box = page.getByRole('textbox', { name: /one small step/ });
  await box.fill('I want to kill myself');
  await page.getByRole('button', { name: 'Skip this step' }).click();
  await expect(page.getByRole('heading', QUESTION)).toBeVisible();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /^No/ }).click();
  await expect(page.getByRole('heading', { name: 'Thought 2 of 2' })).toBeVisible();

  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Now', exact: true }).click();
  await page.getByRole('button', { name: 'Act on it' }).click();
  await box.fill('I want to die');
  // Kept as it is typed: wait for that, as anybody who types it would.
  await page.waitForTimeout(700);
  await page.reload();
  await page.getByRole('button', { name: 'Sort what you put down earlier' }).click();
  await expect(page.getByRole('heading', QUESTION)).toBeVisible();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /^No/ }).click();
  await expect(box).toHaveValue('I want to die');
});

test('the browser refuses to turn text into HTML or a script address', async ({
  page,
  browserName,
}) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  const refused = await page.evaluate(() => {
    if (!('trustedTypes' in window)) return null;
    try {
      // eslint-disable-next-line no-restricted-syntax -- this is what must not be possible
      document.createElement('div').innerHTML = '<b>x</b>';
      return false;
    } catch {
      return true;
    }
  });
  if (browserName === 'chromium') expect(refused).toBe(true);
  else expect(refused).not.toBe(false);
  // Two small pieces are written into the page itself. Nothing else written there runs.
  const ran = await page.evaluate(() => {
    const script = document.createElement('script');
    const words = 'window.ran = true';
    try {
      script.append(words);
      document.head.append(script);
    } catch {
      return false;
    }
    return 'ran' in window;
  });
  expect(ran).toBe(false);
});
