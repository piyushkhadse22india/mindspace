import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Midday, so night mode never interferes whatever the CI clock says.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

/** Reads every stored dump and thought text straight from IndexedDB, bypassing the app. */
async function rawStoredText(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('mindspace');
        open.onerror = () => {
          reject(new Error('open failed'));
        };
        open.onsuccess = () => {
          const database = open.result;
          const tx = database.transaction(['dumps', 'thoughts', 'drafts'], 'readonly');
          const out: string[] = [];
          for (const name of ['dumps', 'thoughts', 'drafts']) {
            const req = tx.objectStore(name).getAll();
            req.onsuccess = () => {
              for (const row of req.result as { text: string }[]) out.push(row.text);
            };
          }
          tx.oncomplete = () => {
            database.close();
            resolve(out);
          };
        };
      }),
  );
}

test('app lock: encrypted at rest, locked on reload, Help now open, unlock restores everything', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click(); // first-run welcome
  await page.getByRole('textbox').fill('A private worry about rent. Another about exams.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('heading', { name: 'Thought 1 of 2' })).toBeVisible();

  await page.goto('./#data');
  // A named companion (F5): the name must never show on the lock screen.
  await page.getByRole('button', { name: /^Your companion/ }).click();
  await page.getByRole('textbox', { name: 'Companion’s name' }).fill('Pebble');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/^Saved\. Pebble will say hello/)).toBeVisible();
  await page.getByRole('button', { name: /^App lock/ }).click();
  await page.getByLabel('New passcode', { exact: true }).fill('correct horse battery');
  await page.getByLabel('Type the new passcode again').fill('correct horse battery');
  await page.getByRole('button', { name: 'Turn on app lock' }).click();
  await expect(page.getByText(/^App lock is on\. You’ll need/)).toBeVisible({ timeout: 20_000 });

  const stored = await rawStoredText(page);
  expect(stored.length).toBeGreaterThanOrEqual(3);
  expect(stored.every((t) => t.startsWith('enc1:'))).toBe(true);
  expect(stored.join(' ')).not.toMatch(/rent|exams/i);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mindspace is locked' })).toBeVisible();
  await expect(page.getByText(/private worry/)).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Pebble');
  await expectAccessible(page);

  await page.getByRole('button', { name: /Need help now/ }).click();
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Pebble');
  await page.getByRole('button', { name: 'Back to Mindspace' }).click();
  await expect(page.getByRole('heading', { name: 'Mindspace is locked' })).toBeVisible();

  await page.getByLabel('Passcode', { exact: true }).fill('wrong passcode');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('That passcode isn’t right.', {
    timeout: 20_000,
  });

  await page.getByLabel('Passcode', { exact: true }).fill('correct horse battery');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByRole('textbox', { name: /what’s on your mind/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByText('A private worry about rent.')).toBeVisible();
});

test('app lock: the safety plan stays readable on Help now while locked (H-19 with H-20)', async ({
  page,
}) => {
  await page.goto('./#help');
  await page.getByRole('button', { name: 'Make a plan' }).click();
  await page.getByLabel('Name').fill('Asha');
  await page.getByLabel('Phone number').fill('98765 43210');
  await page.getByLabel('Thing that helps 1').fill('Call Asha and go for a walk');
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByRole('link', { name: 'Call Asha' })).toBeVisible();

  await page.goto('./#data');
  await page.getByRole('button', { name: /^App lock/ }).click();
  await page.getByLabel('New passcode', { exact: true }).fill('correct horse battery');
  await page.getByLabel('Type the new passcode again').fill('correct horse battery');
  await page.getByRole('button', { name: 'Turn on app lock' }).click();
  await expect(page.getByText(/^App lock is on\. You’ll need/)).toBeVisible({ timeout: 20_000 });

  await page.goto('./');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mindspace is locked' })).toBeVisible();
  await page.getByRole('button', { name: /Need help now/ }).click();
  const plan = page.getByRole('region', { name: 'Your plan' });
  await expect(plan.getByRole('link', { name: 'Call Asha' })).toHaveAttribute(
    'href',
    'tel:9876543210',
  );
  await expect(plan.getByText('Call Asha and go for a walk')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  await expectAccessible(page);

  // SEC-2: whoever holds the locked phone can read and call, but not change the plan.
  await expect(page.getByRole('button', { name: 'Edit plan' })).toHaveCount(0);
  await plan.getByRole('button', { name: 'Unlock to change your plan' }).click();
  await expect(page.getByRole('heading', { name: 'Mindspace is locked' })).toBeVisible();
});
