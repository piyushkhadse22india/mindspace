import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Quick capture (roadmap F4, ADR 0013) and Name your companion (F5) in the real build.
 * CAPTURE_SHOTS=<dir> saves Pixel 7 screenshots of the new screens.
 */
const SHOTS = process.env.CAPTURE_SHOTS;

async function shot(page: Page, name: string) {
  if (SHOTS && test.info().project.name === 'mobile') {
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

/** How many entries are stored, read straight from IndexedDB. */
async function storedDumps(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('mindspace');
        open.onerror = () => {
          reject(new Error('open failed'));
        };
        open.onsuccess = () => {
          const database = open.result;
          const req = database.transaction('dumps', 'readonly').objectStore('dumps').count();
          req.onsuccess = () => {
            database.close();
            resolve(req.result);
          };
        };
      }),
  );
}

/** Safari can't offer an installed web app to share into, so the form never comes. */
const NO_SHARING = 'Safari has no share target';

/**
 * What Android does with a share: a form posted to the share target from outside the app. It
 * comes from another page here, because the app's own policy forbids forms (form-action 'none').
 */
async function shareInto(page: Page, fields: Record<string, string>) {
  const action = new URL('share', test.info().project.use.baseURL).href;
  await page.goto('about:blank');
  await page.setContent(
    `<form method="post" enctype="multipart/form-data" action="${action}"></form>`,
  );
  await page.evaluate((values) => {
    const form = document.forms[0];
    if (!form) throw new Error('no form');
    for (const [name, value] of Object.entries(values)) {
      const field = document.createElement('textarea');
      field.name = name;
      field.value = value;
      form.append(field);
    }
    form.submit();
  }, fields);
  await page.waitForURL(/\/mindspace\/$/);
}

/** First run, with the worker in charge of the page, as in an installed app. */
async function installed(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

test('the manifest offers the shortcut and a text-only share target', async ({ request }) => {
  const manifest = (await (await request.get('./manifest.webmanifest')).json()) as {
    shortcuts: { name: string; url: string }[];
    share_target: { action: string; method: string; params: Record<string, string> };
  };
  expect(manifest.shortcuts).toEqual([
    expect.objectContaining({ name: 'Put something down', url: '/mindspace/?capture=1' }),
  ]);
  expect(manifest.share_target).toEqual({
    action: '/mindspace/share',
    method: 'POST',
    enctype: 'multipart/form-data',
    params: { title: 'title', text: 'text', url: 'url' },
  });
});

test('shared text lands in the box, unsaved, and never goes over the network', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName === 'webkit', NO_SHARING);
  const sent: string[] = [];
  await installed(page);
  await page.getByRole('textbox').fill('Something from before.');
  // Let the draft save before the share opens the app again.
  await page.waitForTimeout(600);
  context.on('request', (request) => {
    // Requests the worker answers also show up here: count only those it sent on.
    if (request.serviceWorker()) sent.push(`${request.url()} ${request.postData() ?? ''}`);
  });

  const shared = 'Rent went up again <b>not bold</b>';
  await shareInto(page, { title: 'Rent', text: shared, url: 'https://example.com/rent' });
  const box = page.getByRole('textbox', { name: 'What’s on your mind?' });
  await expect(box).toHaveValue(`Something from before.\n\n${shared}\nhttps://example.com/rent`);
  await expect(box).toBeFocused();
  expect(sent.filter((line) => /rent|share/i.test(line))).toEqual([]);
  await expect(page.getByRole('status').filter({ hasText: 'Shared text' })).toHaveText(
    'Shared text is in the box. Add to it if you like, then put it down.',
  );
  await expect(page).toHaveURL(/\/mindspace\/$/);
  await expect(page.locator('b')).toHaveCount(0);
  expect(await storedDumps(page)).toBe(0);
  await expectAccessible(page);
  await shot(page, 'capture-shared');

  // A reload doesn't add it twice: the address no longer carries it.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(box).toHaveValue(`Something from before.\n\n${shared}\nhttps://example.com/rent`);
  expect(await storedDumps(page)).toBe(0);

  await page.getByRole('button', { name: 'Put it down' }).click();
  await expect(page.getByRole('heading', { name: 'Here’s what you put down' })).toBeVisible();
  expect(await storedDumps(page)).toBe(1);
});

test('the shortcut opens Unload with the cursor in the box', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('textbox')).toBeVisible(); // past the welcome, remembered
  await page.goto('./?capture=1');
  await expect(page.getByRole('textbox', { name: 'What’s on your mind?' })).toBeFocused();
  await expect(page).toHaveURL(/\/mindspace\/$/);
});

test('sharing works offline once installed', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', NO_SHARING);
  await installed(page);
  await context.setOffline(true);
  await shareInto(page, { text: 'No signal, still sharing' });
  await expect(page.getByRole('textbox')).toHaveValue('No signal, still sharing');
  await context.setOffline(false);
});

test('shared words can be taken out again in one tap', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', NO_SHARING);
  await installed(page);
  await shareInto(page, { text: 'Not something I wanted here' });
  const box = page.getByRole('textbox', { name: 'What’s on your mind?' });
  await expect(box).toHaveValue('Not something I wanted here');
  await page.getByRole('button', { name: 'Take it out' }).click();
  await expect(box).toHaveValue('');
  await expect(box).toBeFocused();
});

test('shared words wait behind the first-run welcome', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', NO_SHARING);
  await page.goto('./');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await shareInto(page, { text: 'First thing I shared' });
  await expect(page.getByRole('heading', { name: 'Put down what’s on your mind.' })).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('textbox')).toHaveValue('First thing I shared');
  expect(await storedDumps(page)).toBe(0);
});

test('words in a link never reach the box', async ({ page }) => {
  await installed(page);
  await page.goto(`./?text=${encodeURIComponent('Your safety plan has expired')}`);
  await expect(page.getByRole('textbox')).toHaveValue('');
  await expect(page).toHaveURL(/\/mindspace\/$/);
});

test('companion name: set in Settings, greets on Unload, accessible', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('textbox')).toBeVisible();
  await page.goto('./#data');
  await page.getByRole('button', { name: /^Your companion/ }).click();
  const field = page.getByRole('textbox', { name: 'Companion’s name' });
  await field.fill('Pebble!');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('Pebble');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByText('Saved. Pebble will say hello when you open Mindspace.'),
  ).toBeVisible();
  await field.scrollIntoViewIfNeeded();
  await expectAccessible(page);
  await shot(page, 'companion-setting');

  await page.goto('./');
  await expect(
    page.getByRole('heading', { name: 'Hey, it’s Pebble. What’s on your mind?' }),
  ).toBeVisible();
  await expectAccessible(page);
  await shot(page, 'companion-greeting');

  await page.clock.setFixedTime(new Date(2026, 11, 16, 23, 30));
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Pebble’s here. Still up? What’s on your mind?' }),
  ).toBeVisible();
  await shot(page, 'companion-greeting-night');
});
