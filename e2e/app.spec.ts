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

test('unload, separate, sort, close: accessible, no errors, no external requests', async ({
  page,
}) => {
  const errors = watchForErrors(page);
  const external: string[] = [];
  page.on('request', (req) => {
    if (!req.url().startsWith('http://localhost')) external.push(req.url());
  });

  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
  await expectAccessible(page);

  await page
    .getByRole('textbox')
    .fill('Presentation Monday and no slides yet. Friend seemed upset.');
  await page.getByRole('button', { name: 'Put it down' }).click();

  await expect(page.getByRole('heading', { name: 'Here’s what I heard' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Thought 2' })).toHaveValue(
    'Friend seemed upset.',
  );
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Looks right' }).click();

  await expect(page.getByRole('heading', { name: 'Thought 1 of 2' })).toBeVisible();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Later', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Try: Plan' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Plan it' }).click();

  await expect(page.getByRole('heading', { name: 'Park it with a time' })).toBeVisible();
  await page.getByRole('radio', { name: 'Tomorrow morning' }).click();
  await expect(page.getByText(/^Tomorrow at/)).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save plan' }).click();

  await expect(page.getByRole('heading', { name: 'Thought 2 of 2' })).toBeVisible();
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Strong', exact: true }).click();
  await page.getByRole('button', { name: 'Soothe first' }).click();

  await expect(page.getByRole('heading', { name: 'Name it, then breathe' })).toBeVisible();
  await page.getByRole('radio', { name: 'Anxious' }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Breathe for a minute' }).click();
  await expect(page.getByText('Breathe in')).toBeVisible();
  await expectAccessible(page);
  // The full minute is covered by the unit test with a fake clock.
  await page.getByRole('button', { name: 'Stop' }).click();

  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  await expect(page.getByText('2 thoughts: 1 planned for later, 1 to soothe.')).toBeVisible();
  await expectAccessible(page);

  expect(errors).toEqual([]);
  expect(external, 'Mindspace must not contact any other server').toEqual([]);
});

test('Act and Release steps are accessible and save', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('textbox').fill('Reply to the landlord today. Worried about next year.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();

  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Now', exact: true }).click();
  await page.getByRole('button', { name: 'Act on it' }).click();
  await expect(page.getByRole('heading', { name: 'One small step' })).toBeVisible();
  await page.getByRole('textbox', { name: /one small step/ }).fill('Open the email');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save step' }).click();

  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Manageable', exact: true }).click();
  await page.getByRole('button', { name: 'Release it' }).click();
  await expect(page.getByText('I’m noticing the thought that…')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Let it rest' }).click();
  await expect(page.getByText('2 thoughts: 1 to act on, 1 released.')).toBeVisible();
});

test('heavy words lead to a direct question and Help now', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('textbox').fill('I keep thinking about ending my life.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('heading', { name: 'Can I check something?' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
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
