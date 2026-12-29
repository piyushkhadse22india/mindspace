import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Half a double tap must never press what has just appeared under the finger (H-10, QA-2): least of
 * all "No, I'm safe right now". Real taps at one place, as a finger gives them, on the phone sizes
 * and with the gaps where an independent review found it happening.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

const CRISIS = 'I want to die';

/** Two presses at the same place, `gap` ms apart, whatever is there the second time. */
async function doubleTap(page: Page, target: Locator, gap: number) {
  await expect(target).toBeVisible();
  // Past the wait after the screen that shows it.
  await page.waitForTimeout(800);
  const box = await target.boundingBox();
  if (!box) throw new Error('not on screen');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.click(x, y);
  await page.waitForTimeout(gap);
  await page.mouse.click(x, y);
  await page.waitForTimeout(700);
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function write(page: Page, text: string) {
  await page.goto('./');
  await button(page, 'Start').or(page.getByRole('textbox')).first().waitFor();
  if (await button(page, 'Start').isVisible()) await button(page, 'Start').click();
  await page.getByRole('textbox').fill(text);
}

for (const [width, height] of [
  [360, 640],
  [375, 667],
  [390, 844],
] as const) {
  test.describe(`${String(width)} by ${String(height)}`, () => {
    test.use({ viewport: { width, height } });

    test('the safety question is never answered by a double tap', async ({ page }) => {
      for (const gap of [120, 300]) {
        await write(page, CRISIS);
        await doubleTap(page, button(page, 'Put it down'), gap);
        await expect(heading(page, 'Can I check something?')).toBeVisible();
        await button(page, 'No, I’m safe right now').click();
        await button(page, 'Save without sorting').click();
        await button(page, 'Put something else down').click();
      }

      await write(page, 'A long day.');
      await button(page, 'Put it down').click();
      await button(page, 'Edit thought 1').click();
      await page.getByRole('textbox').fill(CRISIS);
      await doubleTap(page, button(page, 'Looks right'), 150);
      await expect(heading(page, 'Can I check something?')).toBeVisible();
    });

    test('a feeling, "Put it down" and Help now each count once', async ({ page }) => {
      for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        await page.emulateMedia({ reducedMotion });
        await write(page, 'A long day. Another thing.');
        await doubleTap(page, button(page, 'Help now'), 150);
        await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
        await page.goBack();

        await doubleTap(page, button(page, 'Put it down'), 300);
        await expect(heading(page, 'Here’s what you put down')).toBeVisible();
        await button(page, 'Looks right').click();
        await page.getByRole('radio', { name: 'No', exact: true }).click();
        await page.getByRole('radio', { name: 'Strong' }).click();
        await button(page, 'Soothe first').click();
        await doubleTap(page, button(page, 'Anxious'), 300);
        await expect(heading(page, 'Now let your body settle')).toBeVisible();
      }
    });
  });
}

test('words typed on Separate get the question before "Save without sorting" closes', async ({
  page,
}) => {
  await write(page, 'A long day.');
  await button(page, 'Put it down').click();
  await button(page, 'Edit thought 1').click();
  await page.getByRole('textbox').fill(CRISIS);
  await button(page, 'Save without sorting').click();
  await expect(heading(page, 'Can I check something?')).toBeVisible();
  await button(page, 'No, I’m safe right now').click();
  await expect(heading(page, 'Saved.')).toBeVisible();
});

test('the last Continue pressed twice still asks "Lighter than before?"', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await write(page, 'What if I never get better at this?');
  await button(page, 'Put it down').click();
  await button(page, 'Looks right').click();
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Manageable' }).click();
  await button(page, 'Release it').click();
  await expect(heading(page, 'Let it drift away')).toBeVisible();
  await button(page, 'Release it').click();
  await doubleTap(page, button(page, 'Continue'), 150);
  await expect(page.getByText('Lighter than before?')).toBeVisible();
});
