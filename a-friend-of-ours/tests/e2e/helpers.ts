// Shared steps for the Playwright specs (not a spec itself: no .spec in the name).
import { expect, type Page } from '@playwright/test';

export function watchErrors(page: Page): string[] {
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

/** Title → creator → intro skipped. With `tutorial` the spotlight tutorial is left running; otherwise it is skipped. */
export async function newGame(page: Page, opts: { tutorial?: boolean } = {}): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#btn-new');
  await page.fill('#name-input', 'Vince');
  await page.click('#btn-next');
  await page.click('#btn-start');
  await page.waitForSelector('#story');
  await page.click('#story-skip');
  await expect(page.locator('#tutorial')).toHaveAttribute('data-step', '1');
  if (opts.tutorial) return;
  await page.click('#tut-skip');
  await expect(page.locator('#tutorial')).toHaveCount(0);
  await expect(page.locator('#visit')).toBeVisible();
}

export async function hustle(page: Page, times: number): Promise<void> {
  let misses = 0;
  for (let i = 0; i < times; i++) {
    // A point of the office where the canvas itself is on top: clear of the goals chip, the scene toggle, the
    // visit box and the offer toast, wherever the layout puts them (plain toasts let clicks through).
    const pt = await page.evaluate(() => {
      const slot = document.getElementById('stage-office');
      if (!slot) return null;
      const r = slot.getBoundingClientRect();
      for (const fy of [0.3, 0.45, 0.6, 0.2, 0.75, 0.9])
        for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const x = r.left + r.width * fx;
          const y = r.top + r.height * fy;
          const el = document.elementFromPoint(x, y);
          if (el && slot.contains(el)) return { x, y };
        }
      return null;
    });
    if (!pt) {
      // Something is still moving in (the tutorial's ring, a panel): look again shortly. If the office stays
      // covered (the tutorial moved on to a step that dims it), the clicks would not land anyway: stop.
      if (++misses > 10) return;
      await page.waitForTimeout(100);
      i--;
      continue;
    }
    await page.mouse.click(pt.x, pt.y);
  }
}

export async function answerVisit(page: Page): Promise<void> {
  await page.locator('#visit button[data-opt="1"]').click();
  await page.locator('#visit-continue').click();
}

export async function isShort(page: Page): Promise<boolean> {
  return (await page.locator('html').getAttribute('data-layout')) === 'short';
}

/** Dev builds only (the e2e runs against the dev server): sets cash directly so a test can buy in bulk. */
export async function setCash(page: Page, cash: number): Promise<void> {
  await page.evaluate((c) => {
    const hook = (window as unknown as { __afoo?: { S: () => { cash: number } } }).__afoo;
    if (!hook) throw new Error('dev hook missing');
    hook.S().cash = c;
  }, cash);
}

/** Dev builds only: puts a card on the desk now, as the debug panel's "spawn" does. */
export async function spawnVisit(page: Page, cardId: string): Promise<void> {
  await page.evaluate((id) => {
    const hook = (window as unknown as { __afoo?: { dispatch: (a: unknown) => boolean } }).__afoo;
    if (!hook) throw new Error('dev hook missing');
    if (!hook.dispatch({ type: 'debug', debug: { op: 'card', id } })) throw new Error(`no card ${id}`);
  }, cardId);
}

/** Dev builds only: dispatches a player action straight to the sim. */
export async function act(page: Page, action: Record<string, unknown>): Promise<boolean> {
  return page.evaluate((a) => {
    const hook = (window as unknown as { __afoo?: { dispatch: (a: unknown) => boolean } }).__afoo;
    if (!hook) throw new Error('dev hook missing');
    return hook.dispatch(a);
  }, action);
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Pixels two boxes share (0 when they only touch or one is missing). */
export function overlapArea(a: Rect | null, b: Rect | null): number {
  if (!a || !b) return 0;
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0.5 && h > 0.5 ? w * h : 0;
}
