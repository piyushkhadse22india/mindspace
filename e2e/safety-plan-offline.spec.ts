import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test('a safety plan shows on Help now with a working call link', async ({ page }) => {
  await page.goto('./#help');
  await page.getByRole('button', { name: 'Make a plan' }).click();
  await expectAccessible(page);
  await page.getByLabel('Name').fill('Asha');
  await page.getByLabel('Phone number').fill('+91 98765 43210');
  await page.getByLabel('Thing that helps 1').fill('Step outside and walk to the corner');
  await page.getByRole('button', { name: 'Save plan' }).click();

  const plan = page.getByRole('region', { name: 'Your plan' });
  await expect(plan.getByRole('link', { name: 'Call Asha' })).toHaveAttribute(
    'href',
    'tel:+919876543210',
  );
  await expect(plan.getByText('Step outside and walk to the corner')).toBeVisible();
  await expectAccessible(page);

  await page.reload();
  await expect(page.getByRole('link', { name: 'Call Asha' })).toBeVisible();
  // Helplines stay one tap away below the plan (H-21).
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
});

test('installs a manifest and works offline after the first visit', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click(); // first-run welcome
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBe('/mindspace/manifest.webmanifest');
  const manifest = (await (await page.request.get(manifestHref ?? '')).json()) as {
    start_url: string;
    display: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest).toMatchObject({ start_url: '/mindspace/', display: 'standalone' });
  // Every icon the manifest promises must exist, be a PNG, and have the size it claims.
  for (const icon of manifest.icons) {
    const response = await page.request.get(`/mindspace/${icon.src}`);
    expect(response.status(), icon.src).toBe(200);
    expect(response.headers()['content-type']).toContain('image/png');
    const png = await response.body();
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(`${String(w)}x${String(h)}`, icon.src).toBe(icon.sizes);
  }
  const touchIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await page.request.get(touchIcon ?? '')).status()).toBe(200);

  // Wait until the service worker controls the page (it claims clients on first install).
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
  await page.getByRole('textbox').fill('No signal on the train. Rent is due.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('heading', { name: 'Here’s what you put down' })).toBeVisible();
  await page.goto('./#help');
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeVisible();
  await context.setOffline(false);
});
