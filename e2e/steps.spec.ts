import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { begin } from './seed';

/** Steps that follow through, and "Pretend it's mine" (PRD R30 to R32, ADR 0017). */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name });

async function putDown(page: Page, words: string) {
  await begin(page);
  await page.getByRole('textbox').fill(words);
  await button(page, 'Put it down').click();
  await button(page, 'Looks right').click();
}

async function answer(page: Page, first: string, second: string, action: string) {
  await page.getByRole('radio', { name: first, exact: true }).click();
  await page.getByRole('radio', { name: second, exact: true }).click();
  await heading(page, /./).first().waitFor();
  await button(page, action).click();
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations).toEqual([]);
}

test('what they would tell a friend comes back to them, then the thought can go', async ({
  page,
}) => {
  await putDown(page, 'Everyone noticed I went quiet.');
  await answer(page, 'No', 'Manageable', 'Release it');
  await heading(page, 'Let it drift away').waitFor();
  await expectAccessible(page);
  await button(page, 'What would you tell a friend?').click();
  await expect(heading(page, 'Pretend it’s mine')).toBeFocused();
  await page.getByLabel('What would you tell me?').fill('Quiet is allowed.');
  await expectAccessible(page);
  await button(page, 'Say it').click();
  await expect(heading(page, 'Does it fit you, too?')).toBeFocused();
  await expect(page.getByText('Quiet is allowed.')).toBeVisible();
  await expectAccessible(page);
  // The browser's Back goes one screen back, with the words still there.
  await page.goBack();
  await expect(page.getByLabel('What would you tell me?')).toHaveValue('Quiet is allowed.');
  await button(page, 'Back to the leaf').click();
  await expect(button(page, 'Read what you told me')).toBeVisible();
  await button(page, 'Release it').click();
  await button(page, 'Continue').click();
  await expect(heading(page, 'Saved.')).toBeVisible();
  await expect(page.getByText('1 let go')).toBeVisible();
  await page.goto('./#history');
  await button(page, /Everyone noticed/)
    .first()
    .click();
  await expect(page.getByText('You’d tell a friend: Quiet is allowed.')).toBeVisible();
});

test('a small step can be ticked at the end, and it stays ticked in History', async ({ page }) => {
  await putDown(page, 'I should help my sister move.');
  await answer(page, 'A little', 'Now', 'Act on it');
  await page.getByLabel(/^Which part is yours\?/).fill('Text her about Sunday');
  await button(page, 'Save my step').click();
  await expect(heading(page, 'Got two minutes?')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('checkbox', { name: 'Text her about Sunday' }).check();
  await button(page, 'Done for now').click();
  await expect(heading(page, 'See you later.')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.goto('./#history');
  await button(page, /I should help/)
    .first()
    .click();
  await expect(page.getByText('Step: Text her about Sunday (done)')).toBeVisible();
});

test('the companion’s offer never covers the words, even at double text size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await putDown(page, 'Everyone noticed I went quiet.');
  await answer(page, 'No', 'Manageable', 'Release it');
  await heading(page, 'Let it drift away').waitFor();
  const overlaps = () =>
    page.evaluate(() => {
      const box = (sel: string) => document.querySelector(sel)?.getBoundingClientRect();
      const [ask, lead, pebble, leaf] = [
        '.stream-ask',
        '.lead',
        '.stream-bank svg',
        '.leaf-text',
      ].map(box);
      if (!ask || !lead || !pebble || !leaf) throw new Error('something is missing');
      const hit = (a: DOMRect, b: DOMRect) =>
        a.left < b.right - 1 &&
        b.left < a.right - 1 &&
        a.top < b.bottom - 1 &&
        b.top < a.bottom - 1;
      return [hit(ask, lead), hit(ask, pebble), hit(ask, leaf)];
    });
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 760],
    [412, 915],
    [844, 390],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect(await overlaps(), `${String(width)} by ${String(height)}`).toEqual([
      false,
      false,
      false,
    ]);
  }
  // Everything to finish the step is on the smallest screen.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(button(page, 'Skip this step')).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  expect(await overlaps()).toEqual([false, false, false]);
});
