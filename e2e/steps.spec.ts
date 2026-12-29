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
  await expect(heading(page, 'If you feel like it now:')).toBeVisible();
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

const textSize = (page: Page, percent: number) =>
  page.evaluate((p) => {
    document.documentElement.style.fontSize = `${String(p)}%`;
    window.scrollTo(0, 0);
  }, percent);

const SIZES = [
  [320, 568],
  [320, 690],
  [360, 640],
  [375, 667],
  [390, 760],
  [412, 700],
  [412, 915],
  [844, 390],
  [1280, 800],
] as const;

test('Release at any size of screen and text: nothing covers anything else', async ({ page }) => {
  await putDown(page, 'Everyone noticed I went quiet.');
  await answer(page, 'No', 'Manageable', 'Release it');
  await heading(page, 'Let it drift away').waitFor();
  const wrong: string[] = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const percent of [100, 115, 130, 150, 200]) {
      await textSize(page, percent);
      const found = await page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const box = (sel: string) => {
          const el = document.querySelector(sel);
          if (!el) throw new Error(`${sel} is missing`);
          return el.getBoundingClientRect();
        };
        const hit = (a: DOMRect, b: DOMRect) =>
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1;
        const ask = box('.stream-ask');
        const covered = ['.lead', '.stream-bank .companion', '.leaf-text'].filter((sel) =>
          hit(ask, box(sel)),
        );
        // While the page scrolls behind the buttons, they stand on a ground of their own.
        const dock = document.querySelector('.action-dock');
        const html = document.documentElement;
        if (!dock) throw new Error('no dock');
        const floats =
          getComputedStyle(dock).position === 'sticky' && html.scrollHeight > html.clientHeight + 1;
        await new Promise((done) => setTimeout(done, floats ? 300 : 0));
        const ground = getComputedStyle(dock, '::before');
        if (floats && (ground.content === 'none' || Number(ground.opacity) < 0.99)) {
          covered.push('the words behind the buttons');
        }
        return covered;
      });
      if (found.length > 0) {
        wrong.push(
          `${String(width)}×${String(height)} at ${String(percent)}%: ${found.join(', ')}`,
        );
      }
    }
  }
  expect(wrong).toEqual([]);
  // Everything to finish the step is on the smallest screen.
  await page.setViewportSize({ width: 320, height: 568 });
  await textSize(page, 100);
  await expect(button(page, 'Skip this step')).toBeInViewport({ ratio: 1 });
});

/** How much of a field the docked buttons hide, in px. */
const hidden = (page: Page, field: string) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel)?.getBoundingClientRect();
    const dock = document.querySelector('.action-dock');
    const first = dock?.querySelector('.btn')?.getBoundingClientRect();
    if (!el || !dock || !first) throw new Error('something is missing');
    const edge = getComputedStyle(dock).position === 'sticky' ? first.top : window.innerHeight;
    return Math.max(0, Math.round(el.bottom - edge));
  }, field);

test('the box to answer in is never behind the buttons (WCAG 2.4.11)', async ({ page }) => {
  await putDown(page, 'Everyone noticed I went quiet.');
  await answer(page, 'No', 'Manageable', 'Release it');
  await button(page, 'What would you tell a friend?').click();
  await heading(page, 'Pretend it’s mine').waitFor();
  for (const [width, height, percent] of [
    [360, 640, 130],
    [375, 667, 150],
    [390, 700, 150],
    [412, 732, 150],
    [390, 760, 100],
  ] as const) {
    await page.setViewportSize({ width, height });
    await textSize(page, percent);
    await page.locator('#respond-title').focus();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA')) break;
    }
    await expect(page.locator('.pretend-input')).toBeFocused();
    await expect
      .poll(() => hidden(page, '.pretend-input'), {
        message: `${String(width)}×${String(height)} at ${String(percent)}%`,
      })
      .toBe(0);
  }
});

test('a plan’s first step is seen when it appears', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 732 });
  await putDown(
    page,
    'The bank wants the form back and I still have not found the papers that my father left in one of the many boxes under the stairs',
  );
  await answer(page, 'Yes', 'Later', 'Plan it');
  for (const [width, height] of [
    [412, 732],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole('radio', { name: 'Pick a time' }).click();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.getByRole('radio', { name: 'Tomorrow morning' }).click();
    await expect.poll(() => hidden(page, '.first-step')).toBe(0);
  }
  await expectAccessible(page);
});

test('leaving the box for History keeps kind words, and brings the question for heavy ones', async ({
  page,
}) => {
  await putDown(page, 'Everyone noticed I went quiet.');
  await answer(page, 'No', 'Manageable', 'Release it');
  await button(page, 'What would you tell a friend?').click();
  const box = page.getByLabel('What would you tell me?');
  await box.fill('It will pass.');
  await button(page, 'History').click();
  await heading(page, 'History').waitFor();
  await page.goBack();
  await expect(box).toHaveValue('It will pass.');
  await box.fill('I want to die');
  await button(page, 'History').click();
  await expect(heading(page, 'Can I check something?')).toBeVisible();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: /^No/ }).click();
  await expect(heading(page, 'Let it drift away')).toBeVisible();
  await expect(page.getByText('I want to die')).toHaveCount(0);
});

test('words about suicide left in the box bring the question, never the companion', async ({
  page,
}) => {
  await putDown(page, 'Everyone noticed I went quiet.');
  await answer(page, 'No', 'Manageable', 'Release it');
  await button(page, 'What would you tell a friend?').click();
  await page.getByLabel('What would you tell me?').fill('I want to die');
  await page.goBack();
  await expect(heading(page, 'Can I check something?')).toBeVisible();
  await page.goBack();
  await expect(heading(page, 'Can I check something?')).toBeVisible();
  await expect(page.getByText('I want to die')).toHaveCount(0);
});
