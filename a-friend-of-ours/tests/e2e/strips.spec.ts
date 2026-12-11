// Racket strips (docs/STRIPS.md): every copy bought adds a sprite on the street, the store bar's count matches,
// and the strip is drawn at an integer scale. Runs in every viewport; the rotation case runs once, from portrait.
import { expect, test, type Page } from '@playwright/test';
import { answerVisit, isShort, newGame, setCash, watchErrors } from './helpers';

const strip = (page: Page) => page.locator('[data-strip="protection"]');

async function expectCopies(page: Page, n: number): Promise<void> {
  await expect(page.locator('#biz-protection .owned')).toHaveText(String(n));
  await expect(strip(page)).toHaveAttribute('data-owned', String(n));
  await expect(strip(page)).toHaveAttribute('data-shown', String(n));
  const k = Number(await strip(page).getAttribute('data-scale'));
  expect(Number.isInteger(k) && k >= 1).toBe(true);
}

async function readyToShop(page: Page): Promise<void> {
  await newGame(page);
  // On short phones an open visit fills the right column, so the shop only shows once it is answered.
  if (await isShort(page)) await answerVisit(page);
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
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'landscape');
  await expectCopies(page, 3);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'short');
  // A visit may have arrived meanwhile and taken the right column.
  if (await page.locator('#visit').isVisible()) await answerVisit(page);
  await expectCopies(page, 3);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectCopies(page, 3);
  expect(errors).toEqual([]);
});
