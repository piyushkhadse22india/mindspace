import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Collects console errors and CSP violations; the app should produce none. */
function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test('unload, save, close: works offline-first with no errors', async ({ page }) => {
  const errors = watchForErrors(page);
  const external: string[] = [];
  page.on('request', (req) => {
    if (!req.url().startsWith('http://localhost')) external.push(req.url());
  });

  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('textbox').fill('Presentation Monday. Friend seemed upset.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  await expectAccessible(page);

  expect(errors).toEqual([]);
  expect(external, 'Mindspace must not contact any other server').toEqual([]);
});

test('a draft survives a reload', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('textbox').fill('half a thought');
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByRole('textbox')).toHaveValue('half a thought');
});

test('Help now is one tap away and accessible', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('./');
  await page.getByRole('button', { name: 'Help now' }).click();
  await expect(page).toHaveURL(/#help$/);
  await expect(page.getByRole('link', { name: 'Call 14416' })).toHaveAttribute('href', 'tel:14416');
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test('ships a strict Content Security Policy', async ({ page }) => {
  await page.goto('./');
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("script-src 'self'");
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain('unsafe-eval');
});

test.describe('dark mode', () => {
  test.use({ colorScheme: 'dark' });

  test('unload and help screens meet contrast rules', async ({ page }) => {
    await page.goto('./');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Help now' }).click();
    await expectAccessible(page);
  });
});
