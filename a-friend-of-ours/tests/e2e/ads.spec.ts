// Rewarded ads (SPEC §17, CrazyGames ad rules): while the video plays the game is paused and input is blocked,
// the reward lands only when it finishes, and the cash price stays as the non-ad alternative. Dev builds play a
// 3 s fake ad through the same platform layer the SDK build uses.
import { expect, test } from '@playwright/test';
import { answerVisit, hustle, newGame, watchErrors } from './helpers';

test('the hot streak video blocks input, pauses the clock and rewards only on finish', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough for the ad flow');
  const errors = watchErrors(page);
  await newGame(page);
  await hustle(page, 20);
  await page.locator('#biz-protection button.buy').click();
  await answerVisit(page);

  const offer = page.locator('#offer-hot');
  await expect(offer).toBeVisible({ timeout: 10_000 });
  await expect(offer.locator('button', { hasText: /\$/ })).toBeVisible(); // the cash alternative is always there
  const clock = () =>
    page.evaluate(
      () =>
        (window as unknown as { __afoo: { S: () => { clock: { activeMs: number } } } }).__afoo.S().clock
          .activeMs,
    );

  await offer.locator('button.gold').click();
  await expect(page.locator('.ad-overlay')).toBeVisible();
  await expect(page.locator('#ad-block')).toBeVisible();
  const t0 = await clock();
  await page.waitForTimeout(1000);
  expect(await clock()).toBe(t0); // paused while the video plays
  await expect(page.locator('.toast').last()).not.toContainText(/Hot streak!/);

  await expect(page.locator('.ad-overlay')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('#ad-block')).toHaveCount(0);
  await expect(page.locator('.toast').last()).toContainText(/Hot streak!/);
  await expect(offer).toHaveCount(0);
  await expect.poll(clock).toBeGreaterThan(t0); // the clock runs again
  expect(errors).toEqual([]);
});
