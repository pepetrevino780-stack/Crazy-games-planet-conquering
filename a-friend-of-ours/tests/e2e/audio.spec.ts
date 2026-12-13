// Music, mute and credits (SPEC §16, ROADMAP M13), on a fresh save. Music files load only after the first gesture
// and only the track a moment needs; M mutes from anywhere; the credits screen names every shipped track.
import { expect, test } from '@playwright/test';
import { answerVisit, watchErrors } from './helpers';

test('music streams after a gesture, M mutes, credits list the shipped tracks', async ({ page }) => {
  const errors = watchErrors(page);
  const music: string[] = [];
  page.on('request', (r) => {
    // The dev server also serves tiny `?url` modules that only export each file's URL: count the audio itself.
    if (r.resourceType() !== 'media') return;
    const m = /\/(music_[a-z_]+)\.mp3/.exec(r.url());
    if (m && !music.includes(m[1])) music.push(m[1]);
  });
  // A first visit lands in the game, but nothing loads before the player touches it.
  await page.goto('/');
  await expect(page.locator('#tutorial')).toHaveAttribute('data-step', '1');
  await page.waitForTimeout(500);
  expect(music).toEqual([]);

  // The first tap (Skip tutorial) starts the music: the first visitor is waiting, so the story cue plays; the
  // office loop follows once the visit is answered.
  await page.click('#tut-skip');
  await expect.poll(() => music.length, { timeout: 10_000 }).toBeGreaterThan(0);
  await answerVisit(page);
  await expect.poll(() => music.length, { timeout: 10_000 }).toBeGreaterThan(1);
  expect(music.every((k) => k.startsWith('music_'))).toBe(true);

  await page.keyboard.press('KeyM');
  await expect(page.locator('.toast').last()).toContainText(/Sound: Off/);
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem('afoo.prefs') ?? '{}') as { muted?: boolean },
  );
  expect(saved.muted).toBe(true);

  await page.locator('#btn-settings').click();
  await expect(page.getByRole('button', { name: 'Off', exact: true }).first()).toHaveClass(/gold/);
  await page.locator('#btn-credits').click();
  const credits = page.locator('#credits');
  await expect(credits).toContainText('Kevin MacLeod');
  await expect(credits).toContainText('“Night on the Docks - Sax”');
  await expect(credits).toContainText('Creative Commons: By Attribution 4.0');
  await expect(credits).toContainText('WebAudio');
  expect(errors).toEqual([]);
});
