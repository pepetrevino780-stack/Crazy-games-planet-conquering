// SPEC §21 smoke: boot → new game → click 20× → buy a protection route → answer the first visit → reload →
// state persists. Runs in every viewport project; the rotation case runs once, from portrait.
import { expect, test, type Page } from '@playwright/test';

interface SavedBits {
  owned: number;
  answered: number;
  clicks: number;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Failed requests are reported with their URL; the browser's matching console line adds nothing.
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  return errors;
}

async function newGame(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#btn-new');
  await page.fill('#name-input', 'Vince');
  await page.click('#btn-next');
  await page.click('#btn-start');
  await page.waitForSelector('#story');
  await page.click('#story-skip');
  await expect(page.locator('#visit')).toBeVisible();
}

async function hustle(page: Page, times: number): Promise<void> {
  const box = await page.locator('#stage-office').boundingBox();
  if (!box) throw new Error('no office stage');
  // Upper third of the office: never under the visit overlay.
  for (let i = 0; i < times; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.2);
}

async function answerVisit(page: Page): Promise<void> {
  await page.locator('#visit button[data-opt="1"]').click();
  await page.locator('#visit-continue').click();
}

async function saved(page: Page): Promise<SavedBits> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('afoo.save');
    const s = raw ? JSON.parse(raw) : null;
    return {
      owned: s?.businesses?.protection?.owned ?? 0,
      answered: s?.stats?.visitsAnswered ?? 0,
      clicks: s?.stats?.clicks ?? 0,
    };
  });
}

test('a new game survives a reload', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page);
  await hustle(page, 20);
  // On short phones an open visit fills the right column, so the shop only shows once it is answered.
  const short = (await page.locator('html').getAttribute('data-layout')) === 'short';
  if (short) await answerVisit(page);
  await page.locator('#biz-protection button.buy').click();
  await expect(page.locator('#biz-protection')).toContainText('1');
  if (!short) await answerVisit(page);

  await page.reload();
  const before = await saved(page);
  expect(before.owned).toBe(1);
  expect(before.answered).toBeGreaterThanOrEqual(1);
  expect(before.clicks).toBeGreaterThanOrEqual(20);

  await page.click('#btn-continue');
  await expect(page.locator('#biz-protection')).toBeVisible();
  await expect(page.locator('#biz-protection')).toContainText('1');
  expect(errors).toEqual([]);
});

test('rotating in the middle of a visit keeps it', async ({ page }, info) => {
  test.skip(info.project.name !== 'portrait', 'runs once, from portrait');
  const errors = watchErrors(page);
  await newGame(page);
  const text = await page.locator('#visit').innerText();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'short');
  await expect(page.locator('#visit')).toBeVisible();
  expect((await page.locator('#visit').innerText()).slice(0, 40)).toBe(text.slice(0, 40));
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'landscape');
  await page.locator('#visit button[data-opt="1"]').click();
  await expect(page.locator('#visit-continue')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'portrait');
  await page.locator('#visit-continue').click();
  expect(errors).toEqual([]);
});
