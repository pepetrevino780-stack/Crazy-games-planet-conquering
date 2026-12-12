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
  const box = await page.locator('#stage-office').boundingBox();
  if (!box) throw new Error('no office stage');
  // Upper left of the office: clear of the visit overlay (bottom), the goals chip (top-left corner or bottom),
  // the OFFICE | OPERATION toggle (top-right) and the offer toast (right side).
  for (let i = 0; i < times; i++) await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.25);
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
