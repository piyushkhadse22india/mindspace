import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Plan check-in (PRD R17) and "This came back" (PRD R18), end to end. */
const SHOTS = process.env.FLOW_SHOTS;

async function shot(page: Page, name: string) {
  if (SHOTS && test.info().project.name === 'mobile') {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
  }
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

const UNLOAD = 'What’s on your mind?';
const CARD = /^You planned to come back to:/;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: UNLOAD })).toBeVisible();
});

/** Puts down one thought, sorts it to Plan and plans it with a quick pick. */
async function planOne(page: Page, text: string, pick: string) {
  await page.getByRole('textbox', { name: /what’s on your mind/i }).fill(text);
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Later', exact: true }).click();
  await page.getByRole('button', { name: 'Plan it' }).click();
  await expect(page.getByRole('heading', { name: 'Park it with a time' })).toBeVisible();
  await page.getByRole('radio', { name: pick }).click();
  await page.getByRole('button', { name: 'Save my plan' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
}

test('a plan comes back once its time has passed: Not yet, then It’s done', async ({ page }) => {
  const errors = watchForErrors(page);
  await planOne(page, 'Call the landlord about the boiler.', 'This evening');
  await page.getByRole('button', { name: 'Put something else down' }).click();
  await expect(page.getByRole('heading', { name: UNLOAD })).toBeVisible();
  await expect(page.getByText(CARD)).toHaveCount(0);

  // 8 pm the same day: the plan's time (7 pm) has passed; still daytime.
  await page.clock.setFixedTime(new Date(2026, 11, 16, 20, 0));
  await page.reload();
  const card = page.getByRole('region', { name: CARD });
  await expect(card.getByText('Call the landlord about the boiler.')).toBeVisible();
  await expect(page.getByRole('heading', { name: UNLOAD })).toBeFocused();
  await shot(page, 'checkin-card');
  await expectAccessible(page);

  await card.getByRole('button', { name: 'Not yet' }).click();
  // It is 8 pm: the next 7 pm is tomorrow's, and the pick says so.
  await expect(card.getByRole('radio', { name: 'Tomorrow evening' })).toBeFocused();
  await card.getByRole('radio', { name: 'Tomorrow morning' }).click();
  await shot(page, 'checkin-new-time');
  await expectAccessible(page);
  await card.getByRole('button', { name: 'Save new time' }).click();
  const status = page.getByRole('status').filter({ hasText: 'New time:' });
  await expect(status).toHaveText(/^New time: Tomorrow at 9:00/i);
  await expect(status).toBeFocused();
  await expectAccessible(page);

  // Moved, so not due again tonight; History shows the new time.
  await page.reload();
  await expect(page.getByRole('heading', { name: UNLOAD })).toBeVisible();
  await expect(page.getByText(CARD)).toHaveCount(0);

  // Next morning it comes back; Done closes it for good.
  await page.clock.setFixedTime(new Date(2026, 11, 17, 10, 0));
  await page.reload();
  await page.getByRole('region', { name: CARD }).getByRole('button', { name: 'It’s done' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Marked as done' })).toBeFocused();
  await shot(page, 'checkin-done');
  await expectAccessible(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: UNLOAD })).toBeVisible();
  await expect(page.getByText(CARD)).toHaveCount(0);

  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: /^Call the landlord about the boiler/ }).click();
  await expect(page.getByText(/Came back to it: done/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a due plan waits quietly at night', async ({ page }) => {
  await planOne(page, 'Call the landlord about the boiler.', 'This evening');
  await page.clock.setFixedTime(new Date(2026, 11, 16, 23, 0));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Still up? What’s on your mind?' })).toBeVisible();
  await expect(page.getByText(CARD)).toHaveCount(0);
});

test('"This came back": one gentle line, only when last time felt lighter', async ({ page }) => {
  const errors = watchForErrors(page);
  await planOne(page, 'Worried the rent is due on Friday.', 'This evening');
  await expect(page.getByText(/visited before/)).toHaveCount(0);
  // Only what helped last time is worth a reminder.
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(page.getByText('Thanks. That stays on this device.')).toBeVisible();
  await page.getByRole('button', { name: 'Put something else down' }).click();

  await planOne(page, 'The rent is due Friday and I am worried.', 'Tomorrow morning');
  await expect(
    page.getByRole('status').filter({
      hasText: 'One of these has visited before. Last time you chose Plan, and felt lighter after.',
    }),
  ).toBeVisible();
  await expect(page.getByText(/\b\d+ times\b/)).toHaveCount(0);
  await shot(page, 'came-back-line');
  await expectAccessible(page);
  expect(errors).toEqual([]);
});
