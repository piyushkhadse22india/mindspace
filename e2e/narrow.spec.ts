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
  // An opened row scrolls clear of the dock, tools and all.
  await page.getByRole('button', { name: 'Edit thought 2' }).click();
  const done = await page.getByRole('button', { name: 'Done with thought 2' }).boundingBox();
  const dock = await page.getByRole('button', { name: 'Looks right' }).boundingBox();
  if (!done || !dock) throw new Error('no box');
  expect(done.y + done.height).toBeLessThanOrEqual(dock.y);
  await expectHelpOnScreen(page, 'separate, editing');

  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeVisible();
  await expectHelpOnScreen(page, 'sort');

  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'History', level: 1 })).toBeVisible();
  await expectHelpOnScreen(page, 'history');

  await page.goto('./#data');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expectHelpOnScreen(page, 'your data');
});

test('one word or link without end never pushes a screen sideways', async ({ page }) => {
  const long = `https://example.test/${'a'.repeat(900)}`;
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const fits = async (where: string) => {
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll('main button, main textarea, main input, main p, main li')]
        .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
        .map((el) => `${el.tagName} ${(el.textContent || '').slice(0, 30)}`),
    );
    expect(wide, where).toEqual([]);
    await expectHelpOnScreen(page, where);
  };
  /** Puts the long word into every field on the screen, and looks again. */
  const fill = async (where: string) => {
    const fields = page.getByRole('textbox');
    await expect(fields.first(), where).toBeVisible();
    for (const field of await fields.all()) await field.fill(long);
    await fits(where);
  };

  await page.goto('./');
  await button('Start').click();
  await fill('unload');
  await button('Put it down').click();
  await fits('separate');
  await button('Edit thought 1').click();
  await fill('separate, editing');
  await button('Done with thought 1').click();
  await button('Looks right').click();
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeVisible();
  await fits('sort');
  await button('Show all').press('Enter');
  await fits('sort, the whole thought');

  await button('History').click();
  await expect(page.getByRole('heading', { name: 'History', level: 1 })).toBeVisible();
  await fits('history');
  await page.locator('main details summary, main button[aria-expanded="false"]').first().click();
  await fits('history, open');
  await page
    .getByRole('button', { name: /^Edit words/ })
    .first()
    .click();
  await fill('history, editing words');
});
