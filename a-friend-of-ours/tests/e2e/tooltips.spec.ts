// "Hover to learn, everywhere": every interactive element on the Desk, City, Crew and HQ has a tooltip (data-tip),
// and the one tooltip opens on mouse hover, touch long-press and keyboard focus.
import { expect, test, type Page } from '@playwright/test';
import { answerVisit, newGame, setCash, watchErrors } from './helpers';

/** Visible interactive elements with no tooltip of their own, described so a failure says which. */
async function untipped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sel = 'button, [role=button], a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll<HTMLElement>(sel)]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || getComputedStyle(el).visibility === 'hidden') return false;
        return !el.closest('#tutorial, .ad-overlay, .debug-panel, #debug');
      })
      .filter((el) => !(el.dataset.tip ?? '').trim())
      .map((el) => {
        const id = el.id ? `#${el.id}` : '';
        const cls =
          el.className && typeof el.className === 'string'
            ? `.${el.className.trim().split(/\s+/).join('.')}`
            : '';
        return `${el.tagName.toLowerCase()}${id}${cls} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
      });
  });
}

async function debug(page: Page, op: Record<string, unknown>): Promise<void> {
  await page.evaluate((o) => {
    (window as unknown as { __afoo: { dispatch: (a: unknown) => void } }).__afoo.dispatch({
      type: 'debug',
      debug: o,
    });
  }, op);
}

/** Closes whatever modals the debug jumps opened (rank-up, beats), through their own close buttons. */
async function closeModals(page: Page): Promise<void> {
  for (let i = 0; i < 8 && (await page.locator('.modal-back').count()); i++) {
    await page.locator('.modal-back .modal button[aria-label]').first().click({ timeout: 3000 });
    await page.waitForTimeout(150);
  }
}

async function tab(page: Page, id: string): Promise<void> {
  await closeModals(page);
  await page.click(`#tab-${id}`, { timeout: 5000 });
  await page.waitForTimeout(250);
}

test('every button, link and control on the main pages has a tooltip', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop-small', 'checked at 1280×720, 390×844 and 844×390');
  const errors = watchErrors(page);
  await newGame(page);
  await answerVisit(page);
  await setCash(page, 5e6);
  await debug(page, { op: 'beat', value: 4 });
  await debug(page, { op: 'flag', name: 'city_unlocked', value: true });
  await debug(page, { op: 'rank', value: 1 });
  await page.waitForTimeout(300);
  await closeModals(page);
  const missing: Record<string, string[]> = {};
  missing.desk = await untipped(page);
  if (await page.locator('#scene-operation').count()) {
    await page.click('#scene-operation', { timeout: 5000 });
    await page.waitForTimeout(200);
    missing.operation = await untipped(page);
    await page.click('#scene-office', { timeout: 5000 });
  }
  for (const t of ['city', 'crew', 'hq']) {
    await tab(page, t);
    missing[t] = await untipped(page);
    if (t === 'city') {
      // The Families panel and a block/place panel are where most of the city's numbers live.
      await page.click('#families-open', { timeout: 5000 });
      await page.waitForTimeout(200);
      missing['city:families'] = await untipped(page);
      await closeModals(page);
      await page.locator('#city-places button.biz').first().click({ timeout: 5000 });
      await page.waitForTimeout(200);
      missing['city:place'] = await untipped(page);
      await page.click('#city-panel button[aria-label]', { timeout: 5000 });
    }
    if (t === 'crew') {
      // The Let go dialog: the risk line, its reasons and the four ways out all explain themselves.
      await page.evaluate(() =>
        (window as unknown as { __afoo: { dispatch: (a: unknown) => void } }).__afoo.dispatch({
          type: 'hireCrew',
          roleId: 'muscle',
        }),
      );
      await page.locator('[id^="letgo-"]').first().click({ timeout: 5000 });
      await expect(page.locator('#letgo-chance')).toBeVisible();
      missing['crew:letgo'] = await untipped(page);
      await closeModals(page);
      // A full squad (0.4.0 §11): faces, grade badges, chief, post and strength all explain themselves.
      await page.evaluate(() => {
        const hook = (
          window as unknown as { __afoo: { dispatch: (a: unknown) => void; S: () => { cash: number } } }
        ).__afoo;
        hook.S().cash = 1e7;
        for (let i = 0; i < 5; i++) hook.dispatch({ type: 'hireCrew', roleId: 'muscle', topDollar: i === 0 });
      });
      await expect(page.locator('[id^="squad-"]').first()).toBeVisible();
      missing['crew:squads'] = await untipped(page);
    }
    if (t === 'hq')
      for (const p of await page.locator('[id^="hq-page-"]').all()) {
        await p.click({ timeout: 5000 });
        await page.waitForTimeout(150);
        missing[`hq:${await p.getAttribute('id')}`] = await untipped(page);
      }
  }
  const all = Object.entries(missing).filter(([, v]) => v.length);
  expect(all, JSON.stringify(Object.fromEntries(all), null, 1)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the tooltip opens on hover, on long-press and on keyboard focus, never over its element', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop' && info.project.name !== 'portrait', 'mouse and touch');
  await newGame(page);
  const target = page.locator('#biz-protection button.buy');
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error('no BUY button');
  if (info.project.name === 'desktop') {
    await target.hover();
    await expect(page.locator('.tip-bubble')).toBeVisible({ timeout: 1500 });
    await page.mouse.move(2, 2);
    await expect(page.locator('.tip-bubble')).toHaveCount(0);
    // Keyboard: focus moves with Tab and the tip follows.
    await page.keyboard.press('Tab');
    await target.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(page.locator('.tip-bubble')).toBeVisible();
  } else {
    // Long-press: hold the touch past the long-press delay.
    await page.evaluate(
      ({ x, y }) => {
        const el = document.elementFromPoint(x, y)!;
        el.dispatchEvent(
          new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y }),
        );
      },
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    await expect(page.locator('.tip-bubble')).toBeVisible({ timeout: 1500 });
  }
  const tip = await page.locator('.tip-bubble').boundingBox();
  const el = await target.boundingBox();
  if (tip && el) {
    const overlapX = Math.min(tip.x + tip.width, el.x + el.width) - Math.max(tip.x, el.x);
    const overlapY = Math.min(tip.y + tip.height, el.y + el.height) - Math.max(tip.y, el.y);
    expect(overlapX > 0 && overlapY > 0, 'the tip never covers what it explains').toBe(false);
  }
});
