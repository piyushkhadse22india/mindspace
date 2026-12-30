import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// 5-4-3-2-1 grounding in Soothe (roadmap F3, PRD R19).

test.beforeEach(async ({ page }) => {
  // Midday, so night mode never interferes whatever the CI clock says.
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
});

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

/** Unloads one thought and takes it to Soothe's first screen. */
async function toSoothe(page: Page) {
  await page.getByRole('textbox').fill('Can’t stop replaying what I said.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Strong', exact: true }).click();
  await page.getByRole('button', { name: 'Soothe first' }).click();
  await expect(page.getByRole('heading', { name: 'What are you feeling?' })).toBeVisible();
}

const CHOICES = 'Now let your body settle';
const NOTICE = 'Notice what’s around you';

const STEPS = [
  '5 things you can see',
  '4 things you can feel',
  '3 things you can hear',
  '2 things you can smell',
  '1 thing you can taste',
] as const;

test('notice what’s around you: all five steps, accessible, offline, then shown in History', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await toSoothe(page);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Anxious' }).click();
  await expect(page.getByRole('heading', { name: CHOICES })).toBeFocused();
  await expectAccessible(page);
  // Grounding needs no network at all.
  await context.setOffline(true);
  await page.getByRole('button', { name: NOTICE }).click();

  for (const [i, title] of STEPS.entries()) {
    const heading = page.getByRole('heading', { name: title });
    await expect(heading).toBeFocused();
    await expect(page.getByText(`Step ${String(i + 1)} of 5`)).toBeVisible();
    // Every control is at least 44 by 44 CSS pixels.
    const small = () =>
      // On a short phone the pebble gives up its place, and its button with it.
      page.locator('.grounding button:visible').evaluateAll((buttons) =>
        buttons.flatMap((el) => {
          const { width, height } = el.getBoundingClientRect();
          return width >= 44 && height >= 44
            ? []
            : [`${el.textContent} ${String(width)} by ${String(height)}`];
        }),
      );
    await expect.poll(small).toEqual([]);
    await page.getByRole('button', { name: 'Thing 1' }).click();
    await expect(page.getByRole('button', { name: 'Thing 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    if (i === 0 || i === 4) await expectAccessible(page);
    await page.getByRole('button', { name: i === 4 ? 'Done' : 'Next' }).click();
  }

  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: / Soothe$/ }).click();
  await expect(page.getByText('Felt anxious')).toBeVisible();
  await expect(page.getByText('Grounded with 5-4-3-2-1')).toBeVisible();
  expect(errors).toEqual([]);
});

test('by keyboard alone; Stop returns to the choices and is not counted', async ({ page }) => {
  await toSoothe(page);
  await page.getByRole('button', { name: 'Not sure' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: NOTICE }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: STEPS[0] })).toBeFocused();
  // From the heading, Tab reaches the dots, then Next.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Thing 1' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Thing 1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Next' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: STEPS[1] })).toBeFocused();
  await page.getByRole('button', { name: 'Stop' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: CHOICES })).toBeFocused();
  await page.getByRole('button', { name: 'Finish here' }).focus();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: / Soothe$/ }).click();
  await expect(page.getByRole('combobox', { name: /^Way out/ })).toBeVisible();
  await expect(page.getByText(/Grounded with 5-4-3-2-1/)).toHaveCount(0);
});

test('reduced motion: nothing animates while grounding', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toSoothe(page);
  await page.getByRole('button', { name: 'Not sure' }).click();
  await page.getByRole('button', { name: NOTICE }).click();
  await expect(page.getByRole('heading', { name: STEPS[0] })).toBeFocused();
  await page.getByRole('button', { name: 'Thing 2' }).click();
  await page.getByRole('button', { name: 'Skip this one' }).click();
  await expect(page.getByRole('heading', { name: STEPS[1] })).toBeFocused();
  const running = await page.evaluate(
    () => document.getAnimations().filter((a) => a.playState === 'running').length,
  );
  expect(running).toBe(0);
});

test('the browser’s Back from either exercise returns to the two choices', async ({ page }) => {
  await toSoothe(page);
  await page.getByRole('button', { name: 'Sad', exact: true }).click();
  for (const exercise of ['Breathe for a minute', NOTICE]) {
    await page.getByRole('button', { name: exercise }).click();
    await expect(page.getByRole('heading', { name: CHOICES })).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole('heading', { name: CHOICES })).toBeFocused();
  }
  // Help now comes back to where the person was, with the feeling still named.
  await page.getByRole('button', { name: 'Help now' }).click();
  await page.getByRole('button', { name: 'Back to Mindspace' }).click();
  await expect(page.getByText(/^Feeling sad\./)).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Sad', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'You chose: Soothe' })).toBeVisible();
});

test('contrast themes: a marked dot is told apart by its fill, not only its shadow', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await toSoothe(page);
  await page.getByRole('button', { name: 'Not sure' }).click();
  await page.getByRole('button', { name: NOTICE }).click();
  await page.getByRole('button', { name: 'Thing 1' }).click();
  const dot = (n: number) =>
    page
      .getByRole('button', { name: `Thing ${String(n)}` })
      .locator('span')
      .evaluate((el) => {
        const { backgroundColor, borderTopWidth, borderTopStyle } = getComputedStyle(el);
        return { backgroundColor, edge: `${borderTopWidth} ${borderTopStyle}` };
      });
  expect((await dot(1)).edge).toBe('2px solid');
  expect((await dot(2)).edge).toBe('2px solid');
  await expect(page.getByRole('button', { name: 'Thing 1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // It fades in, so not at once.
  const plain = (await dot(2)).backgroundColor;
  await expect.poll(async () => (await dot(1)).backgroundColor).not.toBe(plain);
});
