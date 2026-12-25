import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { at, begin, seed, type SeedEntry } from './seed';

/** Worry time (PRD R26): set in Your data, offered in Plan, gone through on Unload. */
const SIX = { worryTime: 18 * 60 };
const DUE: SeedEntry = {
  createdAt: at(16, 9),
  thoughts: [
    { text: 'What if I fail the exam?', outcome: 'plan', plannedFor: at(16, 18).getTime() },
    { text: 'Call the landlord.', outcome: 'plan', plannedFor: at(16, 17).getTime() },
  ],
};
const CARD = /^For your worry time:/;

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const card = (page: Page) => page.getByRole('region', { name: CARD });

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

async function expectNoSidewaysScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
}

/** Opens Unload at a time on 16 December, with two plans due and worry time at 6 pm. */
async function openAt(page: Page, hour: number, minute = 0) {
  await begin(page);
  await seed(page, [DUE], SIX);
  await page.clock.setFixedTime(at(16, hour, minute));
  await page.reload();
  await page.getByRole('textbox').waitFor();
}

test('set it, add the daily reminder, and turn it off again', async ({ page }) => {
  await begin(page);
  for (const width of [320, 412]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('./#data');
    await button(page, /^Worry time/).click();
    await expect(page.getByLabel('Time', { exact: true })).toHaveValue('18:00');
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
    await page.getByLabel('Time', { exact: true }).fill('19:30');
    await button(page, 'Turn on').click();
    await expect(page.getByText(/^Worry time is on, every day at 7:30/)).toBeVisible();
    await expect(button(page, /^Worry time/)).toContainText(/7:30/);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      button(page, 'Add a daily reminder to my calendar').click(),
    ]);
    const ics = await readFile(await download.path(), 'utf8');
    expect(ics).toContain('DTSTART:20261216T193000\r\n');
    expect(ics).toContain('RRULE:FREQ=DAILY\r\n');
    // A calendar may be shared, or on show at work (H-13).
    expect(ics + download.suggestedFilename()).not.toMatch(/worry/i);

    await button(page, 'Turn off').click();
    await expect(page.getByText(/^Worry time is off\./)).toBeVisible();
    await expect(page.getByLabel('Time', { exact: true })).toBeFocused();
    await page.goto('./#');
  }
});

for (const width of [320, 360, 412]) {
  test(`one tap in Plan leaves a thought for it, ${String(width)} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await begin(page);
    await seed(page, [], SIX);
    await page.getByRole('textbox').fill('What if I fail the exam?');
    await button(page, 'Put it down').click();
    await button(page, 'Looks right').click();
    await page.getByRole('radio', { name: 'Yes', exact: true }).click();
    await page.getByRole('radio', { name: 'Later', exact: true }).click();
    await button(page, 'Plan it').click();

    // First, on a row of its own, and each of the other four still whole.
    const picks = page.locator('.pill');
    await expect(picks).toHaveCount(5);
    await expect(picks.first()).toHaveText(/^Worry time, today at 6:00/);
    const [wide, ...others] = await picks.evaluateAll((els) =>
      els.map((el) => {
        const { x, y, width: w, height } = el.getBoundingClientRect();
        return { x, y, w, height, cut: el.scrollWidth > el.clientWidth };
      }),
    );
    if (!wide) throw new Error('no picks');
    for (const other of others) {
      expect(other.w).toBeLessThanOrEqual(wide.w);
      expect(other.y).toBeGreaterThanOrEqual(wide.y + wide.height);
    }
    for (const pill of [wide, ...others]) {
      expect(pill.cut).toBe(false);
      expect(pill.height).toBeGreaterThanOrEqual(44);
    }
    await expectNoSidewaysScroll(page);

    await page.getByRole('radio', { name: /^Worry time/ }).click();
    await expectAccessible(page);
    await button(page, 'Save my plan').click();
    await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  });
}

test('goes through what waits, one at a time, to a clear end', async ({ page }) => {
  await openAt(page, 18, 10);
  await expect(page.getByText(/^It’s your worry time\. See what’s waiting below/)).toBeVisible();
  await expect(card(page)).toContainText('What if I fail the exam?');
  await expect(page.getByText('Call the landlord.')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeFocused();
  await expectAccessible(page);

  await button(page, 'Not yet').click();
  const again = page.getByRole('radio', { name: /^Worry time, tomorrow at 6:00/ });
  await expect(again).toBeFocused();
  await again.click();
  await expectAccessible(page);
  await button(page, 'Save new time').click();
  await expect(page.getByText(/^New time: Tomorrow at 6:00/)).toBeFocused();
  await expectAccessible(page);

  await button(page, 'Next one').click();
  await expect(card(page)).toBeFocused();
  await expect(card(page)).toContainText('Call the landlord.');
  await button(page, 'It’s done').click();
  await expect(page.getByText(/^Marked as done\..* your worry time can end here\.$/)).toBeFocused();
  await expect(button(page, 'Next one')).toHaveCount(0);
  await expect(page.getByText(/^It’s your worry time, and nothing is waiting\./)).toBeVisible();
  await expectAccessible(page);
});

test('a double tap answers one thought, not the next one too', async ({ page }) => {
  await openAt(page, 18, 10);
  for (const [name, text] of [
    ['Let it rest', 'What if I fail the exam?'],
    ['It’s done', 'Call the landlord.'],
  ] as const) {
    await expect(card(page)).toContainText(text);
    await page.waitForTimeout(500);
    await button(page, name).dblclick({ delay: 20 });
    await page.waitForTimeout(500);
    // Still on the answer: neither "Next one" nor "Undo" was pressed by the second tap.
    await expect(button(page, 'Undo')).toBeVisible();
    if (name === 'Let it rest') await button(page, 'Next one').dblclick({ delay: 20 });
  }
  await expect(page.getByText(/your worry time can end here\.$/)).toBeVisible();
});

test('is over by night, and other hours keep the ordinary card', async ({ page }) => {
  await openAt(page, 20);
  await expect(page.getByRole('region', { name: /^You planned to come back to:/ })).toBeVisible();
  await expect(page.getByText(/worry time/i)).toHaveCount(0);

  await page.clock.setFixedTime(at(16, 22, 5));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Still up? What’s on your mind?' })).toBeVisible();
  await expect(page.getByText(/worry time/i)).toHaveCount(0);
});
