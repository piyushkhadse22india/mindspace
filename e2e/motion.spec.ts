import { expect, test } from '@playwright/test';

// Midday, so night mode never interferes whatever the CI clock says.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

test('reduced motion: no animation runs on Welcome, Unload or Saved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const running = () =>
    page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);

  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Put down what’s on your mind.' })).toBeVisible();
  expect(await running()).toBe(0);

  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('textbox', { name: /what’s on your mind/i })).toBeVisible();
  expect(await running()).toBe(0);

  await page.getByRole('textbox').fill('One thought here.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Save without sorting' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  expect(await running()).toBe(0);
});

test('Saved: chips arrive one by one, or all at once with reduced motion', async ({ page }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('./');
    const start = page.getByRole('button', { name: 'Start' });
    const box = page.getByRole('textbox', { name: /what’s on your mind/i });
    await expect(start.or(box)).toBeVisible();
    if (await start.isVisible()) await start.click();
    await box.fill('Reply to the landlord. Worried about next year.');
    await page.getByRole('button', { name: 'Put it down' }).click();
    await page.getByRole('button', { name: 'Looks right' }).click();
    await page.getByRole('radio', { name: 'Yes', exact: true }).click();
    await page.getByRole('radio', { name: 'Now', exact: true }).click();
    await page.getByRole('button', { name: 'Act on it' }).click();
    await page.getByRole('textbox', { name: /one small step/ }).fill('Open the letter');
    await page.getByRole('button', { name: 'Save my step' }).click();
    await expect(page.getByRole('heading', { name: 'Thought 2 of 2' })).toBeVisible();
    await page.getByRole('radio', { name: 'No', exact: true }).click();
    await page.getByRole('radio', { name: 'Strong', exact: true }).click();
    await page.getByRole('button', { name: 'Soothe first' }).click();
    await page.getByRole('button', { name: 'Anxious' }).click();
    await page.getByRole('button', { name: 'Finish here' }).click();
    const chips = page.locator('.outcome-chip');
    await expect(chips).toHaveText(['1 small step', '1 soothed']);
    const delays = await chips.evaluateAll((els) =>
      els.map((el) => {
        const { animationName, animationDelay } = getComputedStyle(el);
        return animationName === 'none' ? 0 : parseFloat(animationDelay) * 1000;
      }),
    );
    const apart = Math.round((delays[1] ?? 0) - (delays[0] ?? 0));
    expect(apart).toBe(reducedMotion === 'reduce' ? 0 : 80);
    if (reducedMotion === 'reduce') {
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    }
    await expect(chips.last()).toBeVisible();
  }
});

test('reduced motion: Soothe and Release stay still, and breathing keeps its words and ring', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = async (where: string) => {
    const running = () =>
      page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
    expect(await running(), where).toBe(0);
  };
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('textbox').fill('One thought here. Another thought there.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Strong' }).click();
  await still('the suggestion');
  await page.getByRole('button', { name: 'Soothe first' }).click();
  await page.getByRole('button', { name: 'Not sure' }).click();
  await page.getByRole('button', { name: 'Breathe for a minute' }).click();
  await expect(page.getByText('Breathe in')).toBeVisible();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await still('breathing');
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Finish here' }).click();

  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Manageable' }).click();
  await page.getByRole('button', { name: 'Release it' }).click();
  await page.getByRole('button', { name: 'Release it' }).click();
  await expect(page.getByText('Off it goes.')).toBeVisible();
  await still('released');
});

test('with motion allowed, the companion idles and answer tiles stay clickable', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.companion.animated')).toHaveCount(1);
  await page.getByRole('textbox').fill('Slides are due Monday.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  // Hover first: the tile's hover filter must never lift its label above the radio.
  await page.getByRole('radio', { name: 'Yes', exact: true }).hover();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeChecked();
});
