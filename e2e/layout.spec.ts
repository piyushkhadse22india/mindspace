import { expect, test, type Page } from '@playwright/test';

/**
 * The core flow on a short phone (ui-upgrade.md, R23): the finishing button is always in reach,
 * every step opens at its top with Help now on screen, and nothing hides what is being typed.
 */
test.use({ viewport: { width: 360, height: 640 } });

const WORRY = 'I keep going over what my manager said in the review on Friday afternoon.';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0));
});

async function toCard(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('textbox').fill(WORRY);
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('heading', { name: 'Thought 1 of 1' })).toBeVisible();
}

async function toStep(page: Page, answers: readonly string[], action: string) {
  await toCard(page);
  for (const name of answers) await page.getByRole('radio', { name, exact: true }).click();
  await page.getByRole('button', { name: action }).click();
  await expect(page.locator('#respond-title')).toBeFocused();
}

/** At the top, with Help now and the main button both whole on screen. */
async function expectOpensAtTop(page: Page, where: string, main: string) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollTop), { message: where })
    .toBe(0);
  await expect(page.getByRole('button', { name: 'Help now' }), where).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: main, exact: true }), where).toBeInViewport({
    ratio: 1,
  });
}

const scrollDown = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.scrollTop = 9999;
  });

test('every step and sub-step opens at the top', async ({ page }) => {
  await toStep(page, ['No', 'Strong'], 'Soothe first');
  await expectOpensAtTop(page, 'feeling', 'Skip this step');
  await scrollDown(page);
  await page.getByRole('button', { name: 'Not sure' }).click();
  await expectOpensAtTop(page, 'the two choices', 'Skip this step');
  await scrollDown(page);
  await page.getByRole('button', { name: 'Breathe for a minute' }).click();
  await expectOpensAtTop(page, 'breathing', 'Stop');
  await page.getByRole('button', { name: 'Stop' }).click();
  await scrollDown(page);
  await page.getByRole('button', { name: 'Notice what’s around you' }).click();
  await expectOpensAtTop(page, 'the first sense', 'Next');
  for (let i = 0; i < 4; i++) {
    await scrollDown(page);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(`Step ${String(i + 2)} of 5`)).toBeVisible();
    await expectOpensAtTop(page, `sense ${String(i + 2)}`, i === 3 ? 'Done' : 'Next');
  }
});

for (const [name, answers, action, main] of [
  ['Act', ['Yes', 'Now'], 'Act on it', 'Save my step'],
  ['Plan', ['Yes', 'Later'], 'Plan it', 'Save my plan'],
  ['Release', ['No', 'Manageable'], 'Release it', 'Release it'],
] as const) {
  test(`${name} opens at the top and fits a short phone`, async ({ page }) => {
    await toStep(page, answers, action);
    await expectOpensAtTop(page, name, main);
    const spare = await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
    );
    expect(spare, 'nothing to scroll').toBeLessThanOrEqual(0);
  });
}

test('the main button is in the same place on Separate, Sort, a step and Saved', async ({
  page,
}) => {
  const place = async (name: string) => {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox();
    if (!box) throw new Error(`${name}: not on screen`);
    return Math.round(box.y + box.height);
  };
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('textbox').fill(WORRY);
  await page.getByRole('button', { name: 'Put it down' }).click();
  const separate = await place('Looks right');
  await page.getByRole('button', { name: 'Looks right' }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('radio', { name: 'Now', exact: true }).click();
  await expect.poll(() => place('Act on it')).toBe(separate);
  await page.getByRole('button', { name: 'Act on it' }).click();
  await expect(page.locator('#respond-title')).toBeFocused();
  await expect.poll(() => place('Save my step')).toBe(separate);
  await page.getByRole('button', { name: 'Skip this step' }).click();
  await expect(page.getByRole('heading', { name: 'Saved.' })).toBeVisible();
  await expect.poll(() => place('Done for now')).toBe(separate);
});

test('Saved fits a short phone: the question and both answers are on screen', async ({ page }) => {
  await toStep(page, ['No', 'Manageable'], 'Release it');
  await page.getByRole('button', { name: 'Skip this step' }).click();
  await expect(page.getByText('Lighter than before?')).toBeInViewport();
  /** The button a finger would hit there. Asked again until the screen change has finished. */
  const hit = async (name: string) => {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox();
    if (!box) return null;
    return page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.textContent,
      [box.x + box.width / 2, box.y + box.height / 2] as const,
    );
  };
  for (const name of ['Yes', 'Not really', 'Done for now']) {
    await expect.poll(() => hit(name), { message: 'nothing covers it' }).toBe(name);
  }
});

test('Help now opens at its top from any scrolled page', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.goto('./#data');
  await page.getByRole('button', { name: /^Touch and vibration/ }).click();
  await scrollDown(page);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollTop))
    .toBeGreaterThan(40);
  await page.evaluate(() => {
    window.location.hash = '#help';
  });
  await expect(page.getByRole('heading', { name: /You don’t have to/ })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
  await expect(page.getByRole('link', { name: 'Call 14416' })).toBeInViewport({ ratio: 1 });
});

test('with the keyboard open, the docked buttons never cover the field being typed in', async ({
  page,
  browserName,
}) => {
  /** The line being typed is on screen, and no part of the field is behind the buttons. */
  const uncovered = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const field = el.getBoundingClientRect();
      const dock = document.querySelector('.action-dock')?.getBoundingClientRect();
      const line = field.top + field.height / 2;
      const hit = document.elementFromPoint(field.left + field.width / 2, line);
      return dock !== undefined && dock.top >= field.bottom && hit === el;
    });

  await toStep(page, ['Yes', 'Now'], 'Act on it');
  await page.getByRole('textbox').click();
  // A keyboard takes about 300 px; the app's page shrinks to what is left.
  await page.setViewportSize({ width: 360, height: 340 });
  await page.getByRole('textbox').pressSequentially('Write one line');
  expect(await uncovered('.respond .text-input'), 'Act').toBe(true);
  await page.setViewportSize({ width: 360, height: 640 });

  // With no letters typed, Firefox only brings the field up for a real on-screen keyboard.
  if (browserName === 'firefox') return;
  await page.goBack();
  await page.getByRole('button', { name: 'Choose another way' }).click();
  await page.getByRole('button', { name: /^Plan/ }).click();
  await page.getByRole('radio', { name: 'Pick a time' }).click();
  await page.locator('.custom-time input').focus();
  await page.setViewportSize({ width: 360, height: 340 });
  await page.locator('.custom-time input').press('ArrowUp');
  expect(await uncovered('.custom-time input'), 'Plan').toBe(true);
});

for (const width of [320, 360, 380]) {
  test(`feelings are never cut at ${String(width)} px, with wide text spacing too`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    await toStep(page, ['No', 'Strong'], 'Soothe first');
    for (const spaced of [false, true]) {
      if (spaced) {
        // The spacing WCAG 1.4.12 says must not lose any text.
        await page.evaluate(() => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(
            '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }',
          );
          document.adoptedStyleSheets = [sheet];
        });
      }
      const chips = page.locator('.btn.feeling');
      await expect(chips).toHaveCount(13);
      const bad = await chips.evaluateAll((els) =>
        els.flatMap((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const box = el.getBoundingClientRect();
          const text = range.getBoundingClientRect();
          const whole =
            text.left >= box.left &&
            text.right <= box.right &&
            text.top >= box.top &&
            text.bottom <= box.bottom &&
            box.right <= document.documentElement.clientWidth;
          // By height: Safari's engine reports the words of one line one by one.
          const oneLine = text.height < 1.5 * parseFloat(getComputedStyle(el).lineHeight);
          return whole && oneLine && box.height >= 44 ? [] : [el.textContent];
        }),
      );
      expect(bad, spaced ? 'with text spacing' : 'as designed').toEqual([]);
    }
  });
}

test('a long thought is trimmed, so the question stays on screen, and opens in full', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  const long = 'I keep going over the meeting and what I should have said '.repeat(16).trim();
  await page.getByRole('textbox').fill(long);
  await page.getByRole('button', { name: 'Put it down' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  const no = page.getByRole('radio', { name: 'No', exact: true });
  await expect(no).toBeInViewport();
  // Past the moment in which a new screen takes no taps.
  await expect(page.locator('html[data-tap-wait]')).toHaveCount(0);
  const more = page.getByRole('button', { name: 'Show all' });
  await more.press('Enter');
  await expect(no).not.toBeInViewport();
  await page.getByRole('button', { name: 'Show less' }).press('Enter');
  await expect(more).toBeFocused();
  await expect(no).toBeInViewport();
});

for (const [width, height] of [
  [320, 568],
  [360, 560],
  [640, 360],
] as const) {
  test(`${String(width)} by ${String(height)}: the pebble on its rock is whole`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await toStep(page, ['No', 'Manageable'], 'Release it');
    const pebble = page.locator('.stream-bank .companion');
    await pebble.scrollIntoViewIfNeeded();
    /** What is painted at the top of its head and at its chin. */
    const painted = () =>
      pebble.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const x = box.left + box.width / 2;
        return [0.12, 0.8].map((part) => {
          const hit = document.elementFromPoint(x, box.top + box.height * part);
          return hit?.closest('.companion-touch') !== null;
        });
      });
    await expect.poll(painted).toEqual([true, true]);
  });
}

test('text follows the size chosen in the browser, and Help now stays on screen', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium lets a test choose the text size');
  const client = await page.context().newCDPSession(page);
  await client.send('Page.enable');
  await client.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  for (const width of [320, 412]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./#data');
    const hint = page.getByText('Everything stays on this device unless you make a backup.');
    await expect(hint).toHaveCSS('font-size', '34px');
    const help = await page.getByRole('button', { name: 'Help now' }).boundingBox();
    if (!help) throw new Error('Help now is missing');
    expect(help.x).toBeGreaterThanOrEqual(0);
    expect(help.x + help.width).toBeLessThanOrEqual(width);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      'no sideways scrolling',
    ).toBeLessThanOrEqual(0);
  }
});
