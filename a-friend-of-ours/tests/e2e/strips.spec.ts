// Racket strips (docs/STRIPS.md): every copy bought adds a sprite on the street, the store bar's count matches,
// and the street is drawn at an integer scale: ×2 or more on desktop and phones, ×1 allowed only in short
// landscape. Also: one income number everywhere, and a visit never opens over the Operation view.
import { expect, test, type Page } from '@playwright/test';
import { act, answerVisit, isShort, newGame, setCash, spawnVisit, watchErrors } from './helpers';

const strip = (page: Page) => page.locator('[data-strip="protection"]');

async function expectScale(page: Page): Promise<void> {
  const k = Number(await strip(page).getAttribute('data-scale'));
  expect(Number.isInteger(k)).toBe(true);
  expect(k).toBeGreaterThanOrEqual((await isShort(page)) ? 1 : 2);
  // The street box is exactly 40 native pixels × k device pixels tall.
  const cssH = (await strip(page).boundingBox())?.height ?? 0;
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  expect(Math.abs(cssH * dpr - 40 * k)).toBeLessThan(1.5);
}

async function expectCopies(page: Page, n: number): Promise<void> {
  await expect(page.locator('#biz-protection .owned')).toHaveText(String(n));
  await expect(strip(page)).toHaveAttribute('data-owned', String(n));
  await expect(strip(page)).toHaveAttribute('data-shown', String(n));
  await expectScale(page);
}

/** New game with the tutorial skipped, the first visit answered, and cash to spend. */
async function readyToShop(page: Page): Promise<void> {
  await newGame(page);
  await answerVisit(page);
  await setCash(page, 10_000);
  await expect(strip(page)).toHaveAttribute('data-owned', '0');
}

test('buying a racket adds a sprite to its street and the count matches', async ({ page }) => {
  const errors = watchErrors(page);
  await readyToShop(page);
  const buy = page.locator('#biz-protection button.buy');
  for (let n = 1; n <= 4; n++) {
    await buy.click();
    await expectCopies(page, n);
  }
  expect(errors).toEqual([]);
});

test('rotating keeps the strip, its count and an integer scale', async ({ page }, info) => {
  test.skip(info.project.name !== 'portrait', 'runs once, from portrait');
  const errors = watchErrors(page);
  await readyToShop(page);
  const buy = page.locator('#biz-protection button.buy');
  for (let n = 1; n <= 3; n++) await buy.click();
  await expectCopies(page, 3);
  for (const [width, height, lay] of [
    [1280, 720, 'landscape'],
    [1150, 631, 'landscape'],
    [844, 390, 'short'],
    [390, 844, 'portrait'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('html')).toHaveAttribute('data-layout', lay);
    // A visit may have arrived meanwhile and taken the right column on short phones.
    if (lay === 'short' && (await page.locator('#visit').isVisible())) await answerVisit(page);
    await expectCopies(page, 3);
  }
  expect(errors).toEqual([]);
});

test.describe('in a browser zoomed out to 90 %', () => {
  test.use({ deviceScaleFactor: 0.9 });
  test('streets stay ×2 (80 device pixels), not ×1', async ({ page }, info) => {
    test.skip(!info.project.name.startsWith('desktop'), 'desktop windows only');
    const errors = watchErrors(page);
    await readyToShop(page);
    await page.locator('#biz-protection button.buy').click();
    await expectCopies(page, 1);
    await expect(strip(page)).toHaveAttribute('data-scale', '2');
    expect(errors).toEqual([]);
  });
});

test('the cash panel, the Operation header and the street chips show one income, per second', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await readyToShop(page);
  const buy = page.locator('#biz-protection button.buy');
  for (let n = 1; n <= 5; n++) await buy.click();
  await expectCopies(page, 5);
  // Wages make income and net differ: the panel must show income, and wages on their own line.
  expect(await act(page, { type: 'hireCrew', roleId: 'muscle' })).toBe(true);
  const income = page.locator('#cash-income');
  await expect(income).toHaveText(/^\+\$[\d.,]+[KMBT]?\/s$/);
  await expect(page.locator('#cash-wages')).toHaveText(/−\$[\d.,]+[KMBT]?\/s/);
  await expect(page.locator('#biz-protection .strip-chip')).toContainText('/s');
  const shown = await income.innerText();
  await page.click('#scene-operation');
  await expect(page.locator('#offer-hot')).toHaveCount(0); // offers wait on the Office, off the strips
  await expect(page.locator('#op-income')).toHaveText(new RegExp(`^${shown.replace(/[$+.]/g, '\\$&')} `));
  expect(errors).toEqual([]);
});

test('a visit never opens over the Operation view', async ({ page }) => {
  const errors = watchErrors(page);
  await readyToShop(page);
  await page.locator('#biz-protection button.buy').click();
  await page.click('#scene-operation');
  await expect(page.locator('#operation')).toBeVisible();

  // A visitor walks in while the player looks at the strips: back to the office, OPERATION waits.
  await spawnVisit(page, 'ch1_doyle_raises_price');
  await expect(page.locator('#visit')).toBeVisible();
  await expect(page.locator('#operation')).toHaveCount(0);
  await expect(page.locator('#stage-office')).toBeVisible();
  const op = page.locator('#scene-operation');
  await expect(op).toHaveAttribute('aria-disabled', 'true');
  await op.click({ force: true }); // a tap on the disabled button only explains why
  await expect(page.locator('#operation')).toHaveCount(0);

  // Once answered, the Operation is back.
  await answerVisit(page);
  await expect(op).not.toHaveAttribute('aria-disabled', 'true');
  await op.click();
  await expect(page.locator('#operation')).toBeVisible();
  expect(errors).toEqual([]);
});
