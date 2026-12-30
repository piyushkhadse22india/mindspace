import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { at, begin, seed, type SeedEntry } from './seed';

/** History in daily use: Help now stays in view (SEC3-8), R24 edit or delete, R25 look-back. */
const day = (n: number): SeedEntry => ({
  createdAt: at(n),
  thoughts: [
    {
      text: `Slides for the review, take ${String(n)}`,
      outcome: 'act',
      step: `Opened file ${String(n)}`,
      stepDone: true,
    },
    { text: `Rent and the deposit, day ${String(n)}`, outcome: 'plan' },
    { text: `What I said at dinner ${String(n)}`, outcome: 'release', stepDone: true },
  ],
});
const FORTNIGHT = Array.from({ length: 14 }, (_, i) => day(i + 3));

const help = (page: Page) => page.getByRole('button', { name: 'Help now' });

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

const toBottom = (page: Page) =>
  page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });

/** Whole on screen, and nothing lies over it: a tap at its middle reaches it. */
async function expectHelpReachable(page: Page, where: string) {
  await expect(help(page), where).toBeInViewport({ ratio: 1 });
  const onTop = await help(page).evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  expect(onTop, `${where}: on top`).toBe(true);
}

test.describe('Help now stays in view on a long page (H-02, SEC3-8)', () => {
  test('at the bottom of History, Settings and the look-back', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await begin(page);
    await seed(page, FORTNIGHT);
    for (const [hash, last] of [
      ['#history', page.getByRole('button', { name: /^What I said at dinner 3 / })],
      ['#data', page.getByRole('button', { name: 'Delete everything' })],
      ['#look-back', page.getByText('There’s more in History.')],
    ] as const) {
      await page.goto(`./${hash}`);
      // Drawn to its end, so there is a bottom to go to.
      await last.waitFor();
      await toBottom(page);
      expect(await page.evaluate(() => window.scrollY), hash).toBeGreaterThan(20);
      await expectHelpReachable(page, hash);
    }
    await help(page).click();
    await expect(page.getByRole('link', { name: /14416/ }).first()).toBeVisible();
  });

  test('never covers the control that has focus (WCAG 2.4.11)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await begin(page);
    await seed(page, FORTNIGHT.slice(0, 5));
    await page.goto('./#history');
    await page.getByRole('button', { name: /^Slides for the review, take 3/ }).focus();
    await toBottom(page);
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press('Shift+Tab');
      const clear = () =>
        page.evaluate(() => {
          const header = document.querySelector('.app-header');
          const el = document.activeElement;
          if (!header || !el || header.contains(el)) return true;
          return el.getBoundingClientRect().top >= header.getBoundingClientRect().bottom - 1;
        });
      // Firefox glides there instead of jumping.
      await expect.poll(clear, { message: `stop ${String(i + 1)}` }).toBe(true);
    }
  });

  test('keeps a ground of its own in forced colours, so the page never runs through it', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await begin(page);
    await seed(page, FORTNIGHT);
    await page.goto('./#history');
    await page.getByRole('button', { name: /^What I said at dinner 3 / }).waitFor();
    await toBottom(page);
    const header = page.locator('.app-header.stays[data-scrolled]');
    await expect(header).toBeVisible();
    const ground = await header.evaluate((el) => {
      const { backgroundColor, opacity } = getComputedStyle(el, '::before');
      return { backgroundColor, opacity };
    });
    expect(ground.opacity).toBe('1');
    expect(ground.backgroundColor).toMatch(/^rgb\(/);
  });

  test('gives way where the window is too short to spare the room (WCAG 1.4.10)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 640, height: 320 });
    await begin(page);
    await seed(page, FORTNIGHT.slice(0, 5));
    await page.goto('./#history');
    await expect(page.getByRole('heading', { name: 'Coming up' })).toHaveCount(0);
    await page.getByRole('button', { name: /^Slides for the review, take 3/ }).waitFor();
    await toBottom(page);
    await expect(help(page)).not.toBeInViewport();
  });
});

test.describe('correct or delete one thought (R24)', () => {
  test.beforeEach(async ({ page }) => {
    await begin(page);
    await seed(page, [day(16)]);
    await page.goto('./#history');
  });

  test('the new words are kept, and the old ones are gone from storage', async ({ page }) => {
    await page.getByRole('button', { name: /^Rent and the deposit/ }).click();
    await expectAccessible(page);
    await page.getByRole('button', { name: /^Edit words/ }).click();
    const box = page.getByRole('textbox', { name: 'Edit words' });
    await expect(box).toBeFocused();
    await expectAccessible(page);
    await box.fill('Ask about the deposit');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: /^Ask about the deposit/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: /^Ask about the deposit/ })).toBeVisible();
    const stored = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const open = indexedDB.open('mindspace');
          open.onsuccess = () => {
            const tx = open.result.transaction(['dumps', 'thoughts']);
            const all = [tx.objectStore('dumps').getAll(), tx.objectStore('thoughts').getAll()];
            tx.oncomplete = () => {
              resolve(JSON.stringify(all.map((r) => r.result as unknown)));
            };
          };
        }),
    );
    expect(stored).toContain('Ask about the deposit');
    expect(stored).not.toContain('Rent and the deposit');
  });

  test('a correction is still there after a visit to Help now, or a reload', async ({ page }) => {
    await page.getByRole('button', { name: /^Rent and the deposit/ }).click();
    await page.getByRole('button', { name: /^Edit words/ }).click();
    const box = page.getByRole('textbox', { name: 'Edit words' });
    await box.fill('Rent, half paid');
    await help(page).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.goto('./#history');
    await expect(box).toHaveValue('Rent, half paid');
    await page.reload();
    await expect(box).toHaveValue('Rent, half paid');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: /^Rent, half paid/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: /^Rent, half paid/ })).toBeVisible();
    await expect(box).toHaveCount(0);
  });

  test('delete asks first, and a double tap never answers it', async ({ page }) => {
    await page.getByRole('button', { name: /^What I said at dinner/ }).click();
    await page.waitForTimeout(500);
    const remove = page.getByRole('button', { name: /^Delete this thought/ });
    await remove.dblclick({ delay: 20 });
    const group = page.getByRole('group', { name: 'Confirm delete' });
    await expect(group).toContainText('Delete “What I said at dinner…”?');
    await expectAccessible(page);
    await page.waitForTimeout(500);
    await group.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('button', { name: /^What I said at dinner/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Rent and the deposit/ })).toBeFocused();
    await expect(page.getByRole('button', { name: /^Slides for the review/ })).toBeVisible();
  });
});

test.describe('the look-back (R25)', () => {
  const WEEK: SeedEntry[] = [
    { createdAt: at(1), thoughts: [{ text: 'Priya is upset with me', outcome: 'plan' }] },
    { createdAt: at(5), thoughts: [{ text: 'Priya is upset with me', outcome: 'plan' }] },
    {
      createdAt: at(14),
      lighter: true,
      thoughts: [
        { text: 'Slides', outcome: 'act', step: 'Wrote the title', stepDone: true },
        { text: 'Racing mind', outcome: 'soothe', breathed: true },
      ],
    },
  ];

  test('opens from History, reads well and stays closed about old worries', async ({ page }) => {
    await begin(page);
    await seed(page, WEEK);
    await page.goto('./#history');
    await page.getByRole('button', { name: 'Look back at your week' }).click();
    await expect(page.getByRole('heading', { name: 'Your last seven days' })).toBeFocused();
    await expect(page.getByText('You felt lighter after sorting on Monday.')).toBeVisible();
    await expect(page.getByText('Wrote the title')).toBeVisible();
    await expect(page.getByText('Priya is upset with me')).toHaveCount(0);
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Show what it was' }).click();
    await expect(page.getByText('Priya is upset with me')).toBeVisible();
    await expectAccessible(page);
    // The browser's Back goes where it came from.
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'History', level: 1 })).toBeVisible();
  });

  test('fits a 320 px screen, by day and by night', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await begin(page);
    await seed(page, WEEK);
    for (const now of [at(16, 12), at(16, 23)]) {
      await page.clock.setFixedTime(now);
      await page.goto('./#look-back');
      await page.reload();
      await expect(page.getByText('Wrote the title')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      await expectAccessible(page);
    }
  });
});
