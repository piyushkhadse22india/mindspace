import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Release review fixes for the shared shell: components, utility screens and the lock screen.
// Midday, past the first-run welcome, so night mode never interferes.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

async function start(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('textbox', { name: /what’s on your mind/i })).toBeVisible();
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

/** WCAG 1.4.12 text spacing overrides, as a bookmarklet would apply them. */
async function applyTextSpacing(page: Page) {
  await page.addStyleTag({
    content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important;
      word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }`,
  });
}

async function expectNoSidewaysScroll(page: Page, width: number, where: string) {
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, `${where}: no sideways scroll`).toBeLessThanOrEqual(width);
}

async function turnOnAppLockAndLock(page: Page) {
  await page.goto('./#data');
  await page.getByRole('button', { name: /^App lock/ }).click();
  await page.getByLabel('New passcode', { exact: true }).fill('correct horse battery');
  await page.getByLabel('Type the new passcode again').fill('correct horse battery');
  await page.getByRole('button', { name: 'Turn on app lock' }).click();
  await expect(page.getByText(/^App lock is on\. You’ll need/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Lock now' }).click();
  await expect(page.getByRole('heading', { name: 'Mindspace is locked' })).toBeVisible();
}

test.describe('at 320 px', () => {
  // The text-spacing overrides are an injected style sheet, which the app's CSP would block.
  test.use({ viewport: { width: 320, height: 640 }, bypassCSP: true });

  test('lock screen: Need help now wraps instead of clipping, also with text spacing (A11Y-3, A11Y-4)', async ({
    page,
  }) => {
    await start(page);
    await turnOnAppLockAndLock(page);
    const help = page.getByRole('button', { name: /Need help now/ });
    for (const spacing of [false, true]) {
      if (spacing) await applyTextSpacing(page);
      const where = spacing ? 'lock, text spacing' : 'lock';
      const box = await help.boundingBox();
      expect(box, where).not.toBeNull();
      if (!box) return;
      expect(box.x, where).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, where).toBeLessThanOrEqual(320);
      // The whole label is inside the button: nothing is cut off on either side.
      const clipped = await help.evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(clipped, where).toBe(false);
      await expectNoSidewaysScroll(page, 320, where);
    }
    // History is hidden while locked (UX-9); Help now stays in the header.
    await expect(page.getByRole('button', { name: 'History' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Help now', exact: true })).toBeVisible();
  });

  test('Settings with text spacing: long buttons wrap, nothing scrolls sideways (A11Y-4)', async ({
    page,
  }) => {
    await start(page);
    await page.goto('./#data');
    await applyTextSpacing(page);
    await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Yes, delete everything' })).toBeVisible();
    await expectNoSidewaysScroll(page, 320, 'your data, delete confirm');
  });
});

test('chosen tiles use light ink, not amber, and stay visible in forced colours (UX-12, A11Y-11)', async ({
  page,
}) => {
  await start(page);
  await page.goto('./#data');
  await page.getByRole('button', { name: /^Night mode/ }).click();
  const auto = page.locator('label.pill', { hasText: 'Automatic' }).locator('span');
  const off = page.locator('label.pill', { hasText: 'Off' }).locator('span');
  await expect(page.getByRole('radio', { name: 'Automatic' })).toBeChecked();
  await expect(auto).toHaveCSS('background-color', 'rgb(238, 243, 247)');
  await expect(auto).not.toHaveCSS('background-color', 'rgb(255, 212, 138)');

  await page.emulateMedia({ forcedColors: 'active' });
  const bg = (l: typeof auto) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await bg(auto)).not.toBe(await bg(off));
  // Buttons keep a visible edge when shadows and fills are removed.
  await expect(page.getByRole('button', { name: 'Delete everything', exact: true })).not.toHaveCSS(
    'border-top-style',
    'none',
  );
});

test('destructive buttons are muted rose, never Help now coral (UX-18)', async ({ page }) => {
  await start(page);
  await page.goto('./#data');
  await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
  const yes = page.getByRole('button', { name: 'Yes, delete everything' });
  await expect(yes).toHaveCSS('background-color', 'rgb(227, 166, 184)');
  const help = page.getByRole('button', { name: 'Help now', exact: true });
  const coral = await help.evaluate((el) => getComputedStyle(el).backgroundColor);
  await expect(yes).not.toHaveCSS('background-color', coral);
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expectAccessible(page);
});

test('form controls are styled: no resize grips, D checkboxes, a D file picker (UX-14, UX-17, UX-29)', async ({
  page,
}) => {
  await start(page);
  await expect(page.getByRole('textbox', { name: /what’s on your mind/i })).toHaveCSS(
    'resize',
    'none',
  );
  await page.getByRole('textbox').fill('Slides are due Monday. Rent is due Friday.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Edit thought 1' }).click();
  await expect(page.locator('.card textarea')).toHaveCSS('resize', 'none');

  await page.goto('./#data');
  await page.getByRole('button', { name: /^Touch and vibration/ }).click();
  await page.getByRole('button', { name: /^Restore a backup/ }).click();
  const box = page.getByRole('checkbox', { name: 'Gentle vibration' });
  await expect(box).toHaveCSS('appearance', 'none');
  await expect(box).toHaveCSS('width', '28px');
  await box.check();
  await expect(box).toHaveCSS('background-color', 'rgb(238, 243, 247)');
  await expect(page.getByText('Choose backup file')).toBeVisible();
  await expect(page.getByText('No file yet')).toBeVisible();
  const picker = page.getByLabel('Backup file');
  await picker.setInputFiles({
    name: 'mindspace-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await expect(page.getByText('mindspace-backup.json')).toBeVisible();
  await expectAccessible(page);
});

test('the companion greets, then rests within 5 seconds (A11Y-9)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await start(page);
  await expect(page.locator('.companion.animated')).toHaveCount(1);
  const ends = await page.evaluate(() =>
    document
      .getAnimations()
      .filter(
        (a) =>
          a.effect instanceof KeyframeEffect &&
          a.effect.target instanceof Element &&
          a.effect.target.closest('.companion') !== null,
      )
      .map((a) => Number(a.effect?.getComputedTiming().endTime)),
  );
  expect(ends.length).toBeGreaterThan(0);
  for (const end of ends) {
    expect(Number.isFinite(end)).toBe(true);
    expect(end).toBeLessThanOrEqual(5000);
  }
});

test('keyboard focus is visible on every control of Settings and History (A11Y-1)', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('textbox').fill('A thought to find in History.');
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Save without sorting' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();

  for (const hash of ['#history', '#data']) {
    await page.goto(`./${hash}`);
    await expect(page.locator('h1')).toBeFocused();
    if (hash === '#history') {
      await page.getByRole('button', { name: /^A thought to find in History/ }).click();
    } else {
      // Every row but Delete everything, whose panel takes focus.
      for (const row of await page.locator('.setting-toggle:not(.danger)').all()) await row.click();
    }
    await page.locator('h1').focus();
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const ring = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        // Tiles and the file picker draw focus on the visible part next to the hidden input.
        const shown =
          el.matches('.pill input, .file-picker-control input') && el.nextElementSibling
            ? el.nextElementSibling
            : el;
        const style = getComputedStyle(shown);
        const name =
          el.getAttribute('aria-label') ??
          (el instanceof HTMLInputElement ? el.labels?.[0]?.textContent : null) ??
          el.textContent;
        // Mark each control once, so the walk stops when focus comes round again.
        const again = el.hasAttribute('data-walked');
        el.setAttribute('data-walked', '');
        return {
          again,
          label: `${el.tagName} ${name.trim()}`.slice(0, 60),
          visible: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
          colour: style.outlineColor,
        };
      });
      // Past the last control, focus leaves the page for the browser: the walk is done.
      if (!ring || ring.again) break;
      seen.add(ring.label);
      expect(ring.visible, `${hash}: ${ring.label}`).toBe(true);
      expect(ring.colour, `${hash}: ${ring.label}`).toBe('rgb(169, 196, 255)');
    }
    expect(seen.size, `${hash}: ${[...seen].join(' | ')}`).toBeGreaterThan(3);
  }
});
