import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Midday, past the first-run welcome: these tests are about the utility screens.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
});

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test('History empty state shows the companion with readable text', async ({ page }) => {
  await page.getByRole('button', { name: 'History' }).click();
  await expect(
    page.getByText('Nothing here yet. What you put down will show up here.'),
  ).toBeVisible();
  await expect(page.locator('.history-empty .companion')).toHaveCount(1);
  await expectAccessible(page);
});

test('four thoughts fit on a phone without scrolling, each with one 44 px Edit (U7)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page
    .getByRole('textbox')
    .fill(
      'Priya hasn’t replied and I think she’s upset with me. The rent is due on Friday and I haven’t moved the money. I keep thinking about what my manager said in the review. What if I never get better at this?',
    );
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('button', { name: 'Edit thought 4' })).toBeVisible();
  const { scroll, view } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollHeight,
    view: window.innerHeight,
  }));
  expect(scroll).toBeLessThanOrEqual(view);
  for (const edit of await page.getByRole('button', { name: /^Edit thought/ }).all()) {
    const box = await edit.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('Help now: the second Tele-MANAS number is as readable and tappable as the first', async ({
  page,
}) => {
  await page.goto('./#help');
  const backup = page.getByRole('link', { name: '1-800-891-4416' });
  await expect(backup).toHaveCSS('font-size', '17px');
  await expect(backup).toHaveCSS('color', 'rgb(238, 243, 247)');
  expect((await backup.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test('Help now and the safety check never show the companion or its name (direction D rule)', async ({
  page,
}) => {
  // A named companion greets on Unload, but its name never reaches the crisis screens (F5).
  await expect(page.getByRole('textbox')).toBeVisible(); // the welcome is remembered
  await page.goto('./#data');
  await page.getByRole('button', { name: /^Your companion/ }).click();
  await page.getByRole('textbox', { name: 'Companion’s name' }).fill('Pebble');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/^Saved\. Pebble will say hello/)).toBeVisible();
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /Hey, it’s Pebble/ })).toBeVisible();

  await page.getByRole('button', { name: 'Help now' }).click();
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  await expect(page.locator('main .companion')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Pebble');
  // The Tele-MANAS call is the coral primary action and does not animate.
  const call = page.getByRole('link', { name: 'Call 14416' });
  await expect(call).toHaveCSS('background-color', 'rgb(255, 143, 115)');
  await expect(call).toHaveCSS('transition-duration', '0s');

  await page.getByRole('button', { name: 'Back to Mindspace' }).click();
  await page.getByRole('textbox').fill('I keep thinking about suicide.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('heading', { name: 'Can I check something?' })).toBeVisible();
  await expect(page.locator('main .companion')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Pebble');
  await expectAccessible(page);
});

/** Quiet buttons and tiles whose fill is the same as the card behind them: they'd look like text. */
async function hiddenControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const opaque = (el: Element) => {
      const bg = getComputedStyle(el).backgroundColor;
      return bg === 'transparent' || /, 0\)$/.test(bg) ? null : bg;
    };
    return [...document.querySelectorAll<HTMLElement>('main .btn, main .pill span')]
      .filter((el) => el.checkVisibility() && opaque(el) !== null)
      .filter((el) => {
        let behind = el.parentElement;
        while (behind && opaque(behind) === null) behind = behind.parentElement;
        return behind !== null && opaque(behind) === opaque(el);
      })
      .map((el) => el.textContent.trim());
  });
}

test('buttons stand out from the card they sit on', async ({ page }) => {
  await page.getByRole('textbox').fill('Call the landlord.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Later', exact: true }).click();
  await page.getByRole('button', { name: 'Plan it' }).click();
  await page.getByRole('radio', { name: 'This evening' }).click();
  await page.getByRole('button', { name: 'Save my plan' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  expect(await hiddenControls(page)).toEqual([]);

  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: /^Call the landlord/ }).click();
  await page.getByRole('button', { name: /^Delete this entry/ }).click();
  expect(await hiddenControls(page)).toEqual([]);

  await page.goto('./#data');
  await expect(page.getByRole('heading', { name: 'Your data' })).toBeVisible();
  for (const row of await page.locator('.setting-toggle').all()) await row.click();
  await expect(page.getByRole('button', { name: 'Yes, delete everything' })).toBeVisible();
  expect(await hiddenControls(page)).toEqual([]);

  await page.goto('./#help');
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  expect(await hiddenControls(page)).toEqual([]);

  // The plan check-in card, once the plan's time has passed.
  await page.clock.setFixedTime(new Date(2026, 11, 16, 20, 0));
  await page.goto('./');
  await page.reload();
  const card = page.getByRole('region', { name: 'You planned to come back to:' });
  await expect(card).toBeVisible();
  expect(await hiddenControls(page)).toEqual([]);
  await card.getByRole('button', { name: 'Not yet' }).click();
  expect(await hiddenControls(page)).toEqual([]);
  await expectAccessible(page);
});
