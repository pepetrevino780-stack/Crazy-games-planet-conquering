// Things a playtest caught that a click-through does not: every fast BUY click counts, toasts never sit on the
// desk, tabs or headers, and the "Need $X" bubble never covers the ×1/×10/MAX bar. Run in all four viewports.
import { expect, test, type Page } from '@playwright/test';
import { answerVisit, newGame, overlapArea, setCash, watchErrors } from './helpers';

const owned = async (page: Page) => Number(await page.locator('#biz-protection .owned').textContent());

test('every BUY click counts, however fast, and the button does not move', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page);
  await answerVisit(page);
  await setCash(page, 1e6);
  const btn = page.locator('#biz-protection button.buy');
  await btn.scrollIntoViewIfNeeded();
  const box = await btn.boundingBox();
  if (!box) throw new Error('no BUY button');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  // Three clicks back to back, inside the 0.6 s the bought row flashes: all three buy.
  for (let i = 0; i < 3; i++) {
    await page.mouse.down();
    await page.mouse.up();
  }
  await expect.poll(() => owned(page)).toBe(3);
  // Ten more, one every 50 ms.
  for (let i = 0; i < 10; i++) {
    await page.mouse.down();
    await page.waitForTimeout(20);
    await page.mouse.up();
    await page.waitForTimeout(30);
  }
  await expect.poll(() => owned(page)).toBe(13);
  const after = await btn.boundingBox();
  expect(Math.abs((after?.x ?? 0) - box.x)).toBeLessThan(1);
  expect(Math.abs((after?.y ?? 0) - box.y)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

/** What the toast stack covers, measured in the page: keep-clear elements (clipped by their scroll boxes), header
 *  text, and the desk in the office art (scenes/officeArt.ts: 384 × 280, the desk from row 196). */
async function toastHits(page: Page): Promise<{ count: number; hits: string[] }> {
  return page.evaluate(() => {
    const stack = document.getElementById('toast-stack');
    const count = document.querySelectorAll('#toast-stack .toast').length;
    if (!stack) return { count, hits: [] };
    const st = stack.getBoundingClientRect();
    type B = { left: number; top: number; right: number; bottom: number };
    const area = (a: B, b: B) =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const clipped = (el: Element): B | null => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      let { left, top, right, bottom } = r;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowY;
        if (o !== 'auto' && o !== 'scroll' && o !== 'hidden') continue;
        const c = p.getBoundingClientRect();
        left = Math.max(left, c.left);
        top = Math.max(top, c.top);
        right = Math.min(right, c.right);
        bottom = Math.min(bottom, c.bottom);
      }
      return right > left && bottom > top ? { left, top, right, bottom } : null;
    };
    const hits: string[] = [];
    const keep = [
      '.topbar',
      '.tabbar',
      '#goals-chip',
      '.scene-toggle',
      '#cash',
      '.biz-head',
      '.store-bar',
      '.subtabs',
    ];
    for (const sel of [...keep, '#visit'])
      for (const el of document.querySelectorAll(sel)) {
        const b = clipped(el);
        if (b && area(st, b) > 1) hits.push(sel);
      }
    for (const el of document.querySelectorAll('.h-title')) {
      const rg = document.createRange();
      rg.selectNodeContents(el);
      const b = clipped(el) && rg.getBoundingClientRect();
      if (b && b.width && area(st, b) > 1) hits.push(`header "${el.textContent}"`);
    }
    const slot =
      document.querySelector('#tab-desk.on') && document.querySelector('.stage:not(.op-on) #stage-office');
    if (slot) {
      const r = slot.getBoundingClientRect();
      const dpr = devicePixelRatio || 1;
      const px = Math.max(1, Math.floor(Math.min((r.width * dpr) / 384, (r.height * dpr) / 280))) / dpr;
      const left = r.left + (r.width - 384 * px) / 2;
      const top = r.top + (r.height - 280 * px) / 2;
      if (area(st, { left, right: left + 384 * px, top: top + 196 * px, bottom: top + 280 * px }) > 1)
        hits.push('the desk');
    }
    return { count, hits };
  });
}

/** Two toasts at once: the M key mutes and unmutes, and each says so. A third pushes the oldest out. */
async function threeToasts(page: Page): Promise<void> {
  for (let i = 0; i < 3; i++) await page.keyboard.press('KeyM');
  await page.waitForTimeout(250);
}

test('toasts stack in one safe spot, at most two, gone after about four seconds', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page);
  // Desk with the first visitor in the office.
  await threeToasts(page);
  let r = await toastHits(page);
  expect(r.count).toBeGreaterThan(0);
  expect(r.count).toBeLessThanOrEqual(2);
  expect(r.hits).toEqual([]);
  // Desk with a storefront bought (the hot streak offer may be up too).
  await answerVisit(page);
  await setCash(page, 5000);
  await page.locator('#biz-protection button.buy').click();
  await threeToasts(page);
  expect((await toastHits(page)).hits).toEqual([]);
  for (const tab of ['crew', 'hq']) {
    await page.click(`#tab-${tab}`);
    await threeToasts(page);
    r = await toastHits(page);
    expect(r.count, tab).toBeLessThanOrEqual(2);
    expect(r.hits, tab).toEqual([]);
  }
  await expect(page.locator('#toast-stack .toast')).toHaveCount(0, { timeout: 5000 });
  expect(errors).toEqual([]);
});

test('the "Need $X" bubble opens below BUY (beside or above on a short screen), clear of the ×1/×10/MAX bar', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await newGame(page);
  await answerVisit(page);
  await setCash(page, 0);
  const btn = page.locator('#biz-protection button.buy');
  await expect(btn).toHaveAttribute('aria-disabled', 'true');
  await btn.scrollIntoViewIfNeeded();
  // A tap or click on a disabled BUY shows why (hover does the same with a mouse). The button is aria-disabled,
  // which Playwright will not click unless forced; a player can.
  await btn.click({ force: true });
  const tip = page.locator('.tip-bubble');
  await expect(tip).toContainText('$');
  const tb = await tip.boundingBox();
  const bb = await btn.boundingBox();
  expect(overlapArea(tb, await page.locator('.biz-head').boundingBox())).toBe(0);
  expect(overlapArea(tb, bb)).toBe(0);
  // Below BUY whenever the screen has room there; on a short screen (phone landscape, with the Hustle row above
  // the rackets) above or beside it, still clear of BUY and of the bar, as checked above.
  const room = page.viewportSize()!.height - 8 - ((bb?.y ?? 0) + (bb?.height ?? 0) + 8);
  if ((tb?.height ?? 0) <= room) expect((tb?.y ?? 0) >= (bb?.y ?? 0) + (bb?.height ?? 0)).toBe(true);
  expect(errors).toEqual([]);
});
