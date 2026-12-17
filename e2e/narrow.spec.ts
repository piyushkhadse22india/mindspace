import { expect, test, type Page } from '@playwright/test';

// Hazard H-02: Help now is fully on screen and the page never scrolls sideways, even at 320 px.
test.use({ viewport: { width: 320, height: 640 } });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

async function expectHelpOnScreen(page: Page, where: string) {
  const box = await page.getByRole('button', { name: 'Help now' }).boundingBox();
  expect(box, where).not.toBeNull();
  if (!box) return;
  expect(box.x, where).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, where).toBeLessThanOrEqual(320);
  expect(box.height, where).toBeGreaterThanOrEqual(44);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, `${where}: no sideways scroll`).toBeLessThanOrEqual(320);
  // A11Y-12: the wordmark fits whole, never clipped to "mindspac". Measure with the real font.
  await page.evaluate(() => document.fonts.ready);
  const brand = page.getByRole('button', { name: 'Mindspace' });
  const cut = await brand.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(cut, `${where}: wordmark fits`).toBe(false);
}

test('Help now stays fully on screen at 320 px across the app', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expectHelpOnScreen(page, 'unload');

  await page.getByRole('textbox').fill('Slides for Monday are not started. Rent is due.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('heading', { name: 'Here’s what you put down' })).toBeVisible();
  await expectHelpOnScreen(page, 'separate');

  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeVisible();
  await expectHelpOnScreen(page, 'sort');

  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'History', level: 1 })).toBeVisible();
  await expectHelpOnScreen(page, 'history');

  await page.goto('./#data');
  await expect(page.getByRole('heading', { name: 'Your data' })).toBeVisible();
  await expectHelpOnScreen(page, 'your data');
});
