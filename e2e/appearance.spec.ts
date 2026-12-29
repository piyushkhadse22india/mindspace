import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { at, begin, seed } from './seed';

/** The optional light theme (PRD R27): chosen in Settings, readable everywhere, never at night. */
const DARK = 'rgb(15, 34, 51)';
const LIGHT = 'rgb(232, 239, 245)';

const ground = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const setLight = (page: Page) =>
  page.evaluate(() => {
    localStorage.setItem('mindspace.appearance', 'light');
  });

async function expectAccessible(page: Page, where: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`)),
    where,
  ).toEqual([]);
}

test('Light, Dark and Match device, kept for next time', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await begin(page);
  await page.goto('./#data');
  // The device's own setting changes nothing until it is asked for.
  expect(await ground(page)).toBe(DARK);
  await button(page, /^Appearance/).click();
  await page.getByRole('radio', { name: 'Light', exact: true }).click();
  await expect.poll(() => ground(page)).toBe(LIGHT);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#e8eff5');
  await expect(button(page, /^Appearance/)).toContainText('Light');
  await expectAccessible(page, 'Settings, open row');
  await page.reload();
  await page.getByRole('heading', { name: 'Settings' }).waitFor();
  expect(await ground(page)).toBe(LIGHT);

  await button(page, /^Appearance/).click();
  await page.getByRole('radio', { name: 'Match device' }).click();
  expect(await ground(page)).toBe(LIGHT);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => ground(page)).toBe(DARK);
});

test('night hours are dark on every screen, Help now too', async ({ page }) => {
  await begin(page);
  await setLight(page);
  await page.clock.setFixedTime(at(16, 23));
  await page.reload();
  await page.getByRole('heading', { name: /^Still up\?/ }).waitFor();
  expect(await ground(page)).not.toBe(LIGHT);
  await button(page, 'Help now').click();
  await page.getByRole('link', { name: 'Call 14416' }).waitFor();
  expect(await ground(page)).toBe(DARK);
  // Someone who turned night mode off gets what they chose.
  await seed(page, [], { nightMode: 'off' });
  await page.reload();
  await expect.poll(() => ground(page)).toBe(LIGHT);
});

// The real clock, in a place where it is about noon: the tests' own clock replaces the browser's
// frames, which are what is measured here.
const toNoon = 12 - new Date().getUTCHours();
const NOON = `Etc/GMT${toNoon > 0 ? '-' : '+'}${String(Math.abs(toNoon))}`;

test.describe('from the first frame', () => {
  test.use({ timezoneId: NOON });

  test('a light page never opens dark first', async ({ page }) => {
    await page.goto('./');
    await button(page, 'Start').click();
    // Once Unload shows, the start is stored: a reload before that shows the welcome again.
    await page.getByRole('textbox').waitFor();
    await setLight(page);
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      const look = () => {
        const root = document.documentElement as HTMLElement | null;
        // What each frame is about to show, once the page's styles have arrived.
        const color = root ? getComputedStyle(root).backgroundColor : '';
        if (color && color !== 'rgba(0, 0, 0, 0)') seen.push(color);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.reload();
    // Says what is there instead, if it isn't Unload.
    await expect(page.locator('body')).toContainText('What’s on your mind?', { timeout: 10_000 });
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => [
      ...new Set((window as unknown as { seen: string[] }).seen),
    ]);
    expect(seen).toEqual([LIGHT]);
  });
});

test('every screen meets AA in light', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await setLight(page);
  await page.clock.setFixedTime(at(16, 12));
  await page.reload();
  await button(page, 'Start').waitFor();
  await expectAccessible(page, 'welcome');
  await button(page, 'Start').click();
  await page.getByRole('textbox').waitFor();
  await seed(page, [
    {
      createdAt: at(14),
      thoughts: [
        { text: 'Slides', outcome: 'act', step: 'Open the file', stepDone: true },
        { text: 'Rent', outcome: 'plan', plannedFor: at(15).getTime() },
        { text: 'Dinner', outcome: 'release', stepDone: true },
        { text: 'My chest', outcome: 'soothe', feeling: 'anxious', breathed: true },
      ],
      lighter: true,
    },
    { createdAt: at(13), thoughts: [], text: 'Not sorted yet' },
    { createdAt: at(12), thoughts: [{ text: 'Exam', outcome: 'plan' }] },
  ]);
  await page.reload();
  await page.getByRole('region', { name: /^You planned to come back to:/ }).waitFor();
  await expectAccessible(page, 'Unload with a check-in');
  for (const [hash, ready] of [
    ['#history', button(page, /^Slides/)],
    ['#look-back', page.locator('.screen.look-back h1')],
    ['#help', page.getByRole('link', { name: 'Call 14416' })],
  ] as const) {
    await page.goto(`./${hash}`);
    await ready.waitFor();
    if (hash === '#history') await button(page, /^Slides/).click();
    await expectAccessible(page, hash);
  }
  await page.goto('./#');
  await page.getByRole('textbox').fill('I want to die');
  await button(page, 'Put it down').click();
  await page.getByRole('heading', { name: 'Can I check something?' }).waitFor();
  await expectAccessible(page, 'safety check');
  await button(page, 'No, I’m safe right now').click();
  await button(page, 'Save without sorting').click();
  await button(page, 'Put something else down').waitFor();
  await expectAccessible(page, 'closed after a crisis');
});
