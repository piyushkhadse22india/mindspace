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

// Midday by default, so tests never fall into night mode whatever the CI clock says.
// Past the first-run welcome too, except in the welcome's own tests.
test.beforeEach(async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
  if (testInfo.title.startsWith('welcome')) return;
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
});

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

  await expect(page.getByRole('heading', { name: 'Here’s what you put down' })).toBeVisible();
  await expect(page.getByText('Friend seemed upset.')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Edit thought 2' }).click();
  await expect(page.getByRole('textbox', { name: 'Thought 2' })).toBeFocused();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Done with thought 2' }).click();
  await expect(page.getByRole('button', { name: 'Edit thought 2' })).toBeFocused();
  await page.getByRole('button', { name: 'Looks right' }).click();

  await expect(page.getByRole('heading', { name: 'Thought 1 of 2' })).toBeVisible();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Later', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Park it for later' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Plan it' }).click();

  await expect(page.getByRole('heading', { name: 'Park it with a time' })).toBeVisible();
  await page.getByRole('radio', { name: 'Tomorrow morning' }).click();
  await expect(page.getByText(/^Tomorrow at/)).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save my plan' }).click();

  await expect(page.getByRole('heading', { name: 'Thought 2 of 2' })).toBeVisible();
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Strong', exact: true }).click();
  await page.getByRole('button', { name: 'Soothe first' }).click();

  await expect(page.getByRole('heading', { name: 'What are you feeling?' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Anxious' }).click();
  await expect(page.getByRole('heading', { name: 'Now let your body settle' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Breathe for a minute' }).click();
  await expect(page.getByText('Breathe in')).toBeVisible();
  await expectAccessible(page);
  // The full minute is covered by the unit test with a fake clock.
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Finish here' }).click();

  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  const chosen = page.getByRole('list', { name: 'What you did' }).getByRole('listitem');
  await expect(chosen).toHaveText(['1 planned', '1 soothed']);
  await expect(page.getByText('Lighter than before?')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Done for now' }).click();
  await expect(page.getByRole('heading', { name: 'See you later.' })).toBeFocused();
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
  await page.getByRole('button', { name: 'Save my step' }).click();

  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('radio', { name: 'Manageable', exact: true }).click();
  await page.getByRole('button', { name: 'Release it' }).click();
  await expect(page.getByText('I’m noticing the thought that…')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Release it' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('list', { name: 'What you did' }).getByRole('listitem')).toHaveText([
    '1 small step',
    '1 let go',
  ]);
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
  expect(csp).toContain("require-trusted-types-for 'script'");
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

test('History: search, way out, delete; all accessible', async ({ page }) => {
  await page.goto('./');
  // Search appears from five entries.
  for (const text of [
    'One more.',
    'Two more.',
    'Three more.',
    'Exam results come out on Friday.',
  ]) {
    await page.getByRole('textbox').fill(text);
    await page.getByRole('button', { name: 'Put it down' }).click();
    await page.getByRole('button', { name: 'Save without sorting' }).click();
    await page.getByRole('button', { name: 'Put something else down' }).click();
  }
  await page.getByRole('textbox').fill('Rent is due next week.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Save without sorting' }).click();

  await page.getByRole('button', { name: 'History' }).click();
  await expect(page).toHaveURL(/#history$/);
  await expect(page.getByText('Exam results come out on Friday.')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('searchbox', { name: 'Search your thoughts' }).fill('rent');
  await expect(page.getByText('Exam results come out on Friday.')).toBeHidden();
  await page.getByRole('button', { name: /^Rent is due next week/ }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Delete this entry from/ }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Nothing matches “rent”.')).toBeVisible();
});

test('Settings: real encrypted backup download and restore', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('textbox').fill('A thought worth keeping safe.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Save without sorting' }).click();

  await page.goto('./#data');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Back up/ }).click();
  await page.getByRole('button', { name: /^Restore a backup/ }).click();
  await expectAccessible(page);
  await page.getByLabel(/^Passphrase/).fill('correct horse battery');
  await page.getByLabel('Type it again').fill('correct horse battery');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download encrypted backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^mindspace-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  const contents = await (await import('node:fs/promises')).readFile(path, 'utf8');
  expect(contents).not.toContain('worth keeping');

  await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, delete everything' }).click();
  await expect(page.getByText('Everything has been deleted.')).toBeVisible();

  await page.getByLabel('Backup file').setInputFiles(path);
  await page.getByLabel('Its passphrase').fill('correct horse battery');
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('Added 1 entry.')).toBeVisible();
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByText('A thought worth keeping safe.')).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`night mode is dim, accessible and keeps Help now (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.clock.setFixedTime(new Date(2026, 11, 16, 23, 30));
    await page.goto('./');
    await expect(
      page.getByText('It’s late. Put it down, and leave the sorting for the morning.'),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/night/);
    await expect(page.getByRole('button', { name: 'Help now' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('textbox').fill('Cannot sleep.');
    await page.getByRole('button', { name: 'Put it down' }).click();
    await expect(page.getByText('It’ll be here in the morning.')).toBeVisible();
    await expectAccessible(page);

    // As dim everywhere, except Help now, which looks the same at any hour (H-17).
    await page.getByRole('button', { name: 'History' }).click();
    await expect(page.getByText('Cannot sleep.')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/night/);
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.locator('html')).toHaveClass(/night/);
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Help now' }).click();
    await expect(page.locator('html')).not.toHaveClass(/night/);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`welcome: first run is accessible, keeps Help now, and shows once (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    await expect(
      page.getByRole('heading', { name: 'Put down what’s on your mind.' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Help now' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Put down what’s on your mind.' })).toHaveCount(
      0,
    );
  });
}
