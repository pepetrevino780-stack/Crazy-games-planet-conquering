// The spotlight tutorial (SPEC §13.6): step 1 on a new game, every action moves it on, Skip ends it, and once it
// is over a reload never brings it back. Also: How to Play opens in every viewport, and Settings can replay it.
import { expect, test, type Page } from '@playwright/test';
import { answerVisit, hustle, newGame, overlapArea, watchErrors } from './helpers';

const tut = (page: Page) => page.locator('#tutorial');

async function expectStep(page: Page, id: string): Promise<void> {
  await expect(tut(page)).toHaveAttribute('data-id', id, { timeout: 5000 });
}

test('the tutorial walks through all seven steps and stays done after a reload', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page, { tutorial: true });
  await expectStep(page, 'goal');
  await expect(page.locator('#tut-skip')).toBeVisible();
  await page.click('#tut-next');

  await expectStep(page, 'hustle');
  // Hustling moves on by itself once there is enough for the first route.
  for (let i = 0; i < 12 && (await tut(page).getAttribute('data-id')) === 'hustle'; i++)
    await hustle(page, 5);
  await expectStep(page, 'buy');

  await page.locator('#biz-protection button.buy').click();
  await expect(page.locator('[data-strip="protection"]')).toHaveAttribute('data-shown', '1');
  // The first storefront stays in view for ~1.5 s after its pop-in before the screen dims again.
  await page.waitForTimeout(1300);
  await expect(tut(page)).toHaveAttribute('data-id', 'buy');
  await expectStep(page, 'money');
  // The Money box sits beside the cash panel, never over the racket list and the new street.
  const tutBox = await page.locator('.tut-box').boundingBox();
  expect(overlapArea(tutBox, await page.locator('#biz-protection').boundingBox())).toBe(0);
  expect(overlapArea(tutBox, await page.locator('#cash').boundingBox())).toBe(0);
  await page.click('#tut-next');
  await expectStep(page, 'heat');
  await page.click('#tut-next');

  await expectStep(page, 'visit');
  await expect(page.locator('#visit')).toBeVisible();
  await answerVisit(page);
  await expectStep(page, 'tabs');
  await page.click('#tut-next');
  await expect(tut(page)).toHaveCount(0);

  await page.reload();
  await page.click('#btn-continue');
  await expect(page.locator('#biz-protection')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(tut(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a brand-new browser profile lands in the game in zero clicks, with the tutorial', async ({
  browser,
}, info) => {
  // A fresh context is a fresh profile: no save, no prefs, nothing cleared by hand.
  const ctx = await browser.newContext({ ...info.project.use, baseURL: 'http://localhost:5173/' });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto('/');
  // CrazyGames Full Launch: "land new users in gameplay immediately". No title, creator, origin or intro panels.
  await expect(tut(page)).toHaveAttribute('data-step', '1');
  await expect(page.locator('#btn-new, #btn-continue, #name-input, #story')).toHaveCount(0);
  await expect(page.locator('#tab-desk')).toHaveClass(/on/);
  const player = await page.evaluate(() => {
    const hook = (
      window as unknown as { __afoo?: { S: () => { player: { name: string; originId?: string } } } }
    ).__afoo;
    return hook?.S().player;
  });
  expect(player?.name.length).toBeGreaterThan(1);
  expect(player?.originId).toBe('kid'); // data/origins.json → quickStart
  // The game was saved at once: a reload is a returning player (the title, outside CrazyGames).
  await page.reload();
  await expect(page.locator('#btn-continue')).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test('the name can change in Settings', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page);
  await page.click('#btn-settings');
  await page.fill('#settings-name', 'Sal Rizzo');
  await page.click('#btn-rename');
  await expect(page.locator('.toast').last()).toContainText('Name changed');
  const name = await page.evaluate(
    () => (window as unknown as { __afoo: { S: () => { player: { name: string } } } }).__afoo.S().player.name,
  );
  expect(name).toBe('Sal Rizzo');
  expect(errors).toEqual([]);
});

test('New game over an existing save starts the tutorial again', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page); // tutorial skipped, so the save says done
  await page.reload();
  await expect(page.locator('#btn-continue')).toBeVisible();
  await page.click('#btn-new');
  await page.click('#confirm-yes');
  await page.fill('#name-input', 'Vince');
  await page.click('#btn-next');
  await page.click('#btn-start');
  await page.click('#story-skip');
  await expect(tut(page)).toHaveAttribute('data-step', '1');
  expect(errors).toEqual([]);
});

test('Skip ends the tutorial for good', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page, { tutorial: true });
  await page.click('#tut-skip');
  await expect(tut(page)).toHaveCount(0);
  // The first visitor was only waiting for the tutorial.
  await expect(page.locator('#visit')).toBeVisible();
  await page.reload();
  await page.click('#btn-continue');
  await expect(page.locator('#visit')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(tut(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('How to Play opens from the top bar, and Settings replays the tutorial', async ({ page }) => {
  const errors = watchErrors(page);
  await newGame(page);
  await page.click('#btn-help');
  const howto = page.locator('#howto');
  await expect(howto).toBeVisible();
  for (const term of ['Made man', 'Capo', 'Front', 'The Feds', 'Turf', 'Tribute'])
    await expect(howto).toContainText(term);
  // The dialog fits the viewport (its body scrolls rather than spilling off-screen).
  const box = await page.locator('[role="dialog"]:has(#howto)').boundingBox();
  const vp = page.viewportSize();
  expect(box && vp && box.width <= vp.width && box.height <= vp.height).toBe(true);
  await page.keyboard.press('Escape');
  await expect(howto).toHaveCount(0);

  await page.click('#btn-settings');
  await page.click('#btn-replay-tutorial');
  await expect(tut(page)).toHaveAttribute('data-step', '1');
  expect(errors).toEqual([]);
});
