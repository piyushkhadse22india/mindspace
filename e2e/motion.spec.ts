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
  await page.getByRole('button', { name: 'Just save it' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  expect(await running()).toBe(0);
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
