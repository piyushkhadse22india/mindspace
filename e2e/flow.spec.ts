import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The sorting flow as people really leave and come back to it: Back, Help now, reloads, and
 * the close after the crisis route (release review: QA-1/3/4/11, UX-1/2/3/7/11, A11Y-1/2/8).
 */
const SHOTS = process.env.FLOW_SHOTS;

function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function shot(page: Page, name: string) {
  if (SHOTS && test.info().project.name === 'mobile') {
    // Let any screen transition finish first.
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

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
});

async function putDown(page: Page, text: string) {
  await page.getByRole('textbox', { name: /what’s on your mind/i }).fill(text);
  await page.getByRole('button', { name: 'Put it down' }).click();
}

async function toSort(page: Page, text: string) {
  await putDown(page, text);
  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('heading', { name: /^Thought 1 of/ })).toBeVisible();
}

test('Back steps back inside a session and never leaves the app (UX-2)', async ({ page }) => {
  await toSort(page, 'Reply to the landlord today. Worried about next year.');
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Later', exact: true }).click();
  await page.getByRole('button', { name: 'Plan it' }).click();
  await expect(page.getByRole('heading', { name: 'Park it with a time' })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('heading', { name: 'You chose: Plan' })).toBeVisible();
  await shot(page, 'sort-you-chose');
  await expectAccessible(page);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Here’s what you put down' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sort what you put down earlier' })).toBeVisible();
  expect(page.url()).toContain('/mindspace/');
});

test('Help now mid-step and a reload both return to the open step (QA-1)', async ({ page }) => {
  await toSort(page, 'Only worry here.');
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Later', exact: true }).click();
  await page.getByRole('button', { name: 'Plan it' }).click();
  await page.getByRole('button', { name: 'Help now' }).click();
  await page.getByRole('button', { name: 'Back to Mindspace' }).click();
  await expect(page.getByRole('heading', { name: 'Park it with a time' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Sort what you put down earlier' }).click();
  await expect(page.getByRole('heading', { name: 'Park it with a time' })).toBeVisible();
  await page.getByRole('radio', { name: 'Tomorrow morning' }).click();
  await page.getByRole('button', { name: 'Save my plan' }).click();
  await expect(page.getByText('Lighter than before?')).toBeVisible();
  await shot(page, 'closed-payoff');
  await expectAccessible(page);
});

test('the last words survive an immediate reload (QA-3)', async ({ page }) => {
  await page.getByRole('textbox').fill('written a moment ago');
  await page.reload();
  await expect(page.getByRole('textbox')).toHaveValue('written a moment ago');
});

test('saved words never come back into the box (UX-1)', async ({ page }) => {
  for (const text of ['First entry here.', 'Words I already saved.']) {
    await putDown(page, text);
    await page.getByRole('button', { name: 'Save without sorting' }).click();
    await page.getByRole('button', { name: 'Put something else down' }).click();
  }
  await page.waitForTimeout(700);
  await expect(page.getByRole('textbox')).toHaveValue('');
  await page.reload();
  await expect(page.getByRole('textbox')).toHaveValue('');
});

test('Separate keeps edits through Help now and a reload (QA-4)', async ({ page }) => {
  await putDown(page, 'Rent is due soon. Sleep is bad.');
  await page.getByRole('button', { name: 'Edit thought 1' }).click();
  await page.getByRole('textbox', { name: 'Thought 1' }).fill('Rent is due on Friday.');
  await page.getByRole('button', { name: 'Help now' }).click();
  await page.getByRole('button', { name: 'Back to Mindspace' }).click();
  await expect(page.getByText('Rent is due on Friday.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Sort what you put down earlier' }).click();
  await expect(page.getByText('Rent is due on Friday.')).toBeVisible();
  await shot(page, 'separate-sticky');
  await expect(page.getByRole('button', { name: 'Looks right' })).toBeInViewport();
});

test('after the crisis route: plain, still, no errors (UX-3, UX-7, UX-11, QA-11)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = watchForErrors(page);
  // Count View Transitions: Help now and the safety check must start none.
  await page.evaluate(() => {
    const counter = window as unknown as { vtCount: number };
    counter.vtCount = 0;
    const original: unknown = Reflect.get(document, 'startViewTransition');
    if (typeof original !== 'function') return;
    Reflect.set(document, 'startViewTransition', (...args: unknown[]): unknown => {
      counter.vtCount += 1;
      const result: unknown = Reflect.apply(original, document, args);
      return result;
    });
  });
  await putDown(page, 'I keep thinking about ending my life.');
  await expect(page.getByRole('heading', { name: 'Can I check something?' })).toBeVisible();
  await expect(page.locator('.glow-backdrop')).toHaveCount(0);
  await shot(page, 'safety-check-plain');
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to Mindspace' }).click();
  await expect(page.getByRole('heading', { name: 'Your words are saved.' })).toBeVisible();
  await expect(page.getByText('Look after yourself first.')).toBeVisible();
  await expect(page.locator('.companion')).toHaveCount(0);
  await expect(page.locator('.glow-backdrop')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Help now' })).toBeVisible();
  await shot(page, 'closed-after-crisis');
  await expectAccessible(page);
  expect(await page.evaluate(() => (window as unknown as { vtCount: number }).vtCount)).toBe(0);
  expect(errors).toEqual([]);
});

test('focus is visible on the way-out tiles and never falls to the page (A11Y-1, A11Y-2)', async ({
  page,
}) => {
  await toSort(page, 'A worry about the future.');
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Now', exact: true }).click();
  await shot(page, 'sort-suggestion');
  await page.getByRole('button', { name: 'Choose another way' }).click();
  await expect(page.getByRole('heading', { name: 'Which way out fits?' })).toBeFocused();
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const style = getComputedStyle(el);
    return { cls: el.className, color: style.outlineColor, width: style.outlineWidth };
  });
  expect(ring.cls).toContain('outcome');
  expect(ring.width).toBe('3px');
  // The standard light focus ring (#a9c4ff), not the night ground colour.
  expect(ring.color).toBe('rgb(169, 196, 255)');
  await shot(page, 'sort-other-focus');
});

test('Release waits for Continue, with focus on it (A11Y-8)', async ({ page }) => {
  await toSort(page, 'Worried about next year.');
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Manageable', exact: true }).click();
  await page.getByRole('button', { name: 'Release it' }).click();
  await expect(page.getByRole('heading', { name: 'Let it drift away' })).toBeVisible();
  await shot(page, 'release');
  await page.getByRole('button', { name: 'Release it' }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
  await page.waitForTimeout(3_000);
  await expect(page.getByText('Off it goes.')).toBeVisible();
  await shot(page, 'release-done');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
});
