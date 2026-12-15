// The office's pets and bodyguard (0.4.0 §10): idles run inside their 0.5 ms frame budget, glance at the door when
// a visitor walks in, stop under reduced motion, and give way to idle frames when the art pipeline ships them.
// Fresh browser profile per test (no save).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { act, answerVisit, newGame, setCash, spawnVisit, watchErrors } from './helpers';

const office = JSON.parse(readFileSync('data/office.json', 'utf8')) as {
  condition: { projects: { id: string }[] };
  idles: { budgetMs: number };
};

interface Rig {
  lookUntil: number;
  step: unknown;
}

/** What the office scene's idles hold right now (the rigs' fields are private in TypeScript, plain at runtime). */
async function rigs(
  page: Page,
): Promise<{ count: number; looking: number; stepping: number; frameMs: number }> {
  return page.evaluate(() => {
    type Scene = { time: { now: number }; idles: { rigs: Rig[]; frameMs: number } };
    const w = window as unknown as { __afooGame: { scene: { getScene: (k: string) => Scene } } };
    const sc = w.__afooGame.scene.getScene('office');
    const list = sc.idles.rigs;
    return {
      count: list.length,
      looking: list.filter((r) => r.lookUntil > sc.time.now).length,
      stepping: list.filter((r) => r.step).length,
      frameMs: sc.idles.frameMs,
    };
  });
}

async function furnish(page: Page): Promise<void> {
  await newGame(page);
  await answerVisit(page);
  await setCash(page, 1e9);
  // Every repair first, so no pet or item waits on the office stage.
  for (const p of office.condition.projects) await act(page, { type: 'repairOffice', id: p.id });
  for (const id of ['parrot', 'dobermans', 'crocodile', 'lion_cub']) await act(page, { type: 'buyPet', id });
  for (const id of ['aquarium', 'bodyguard']) await act(page, { type: 'buyOfficeItem', id });
  await page.waitForTimeout(500);
}

test('idles run inside the frame budget, react to a visitor and stop under reduced motion', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough for the Phaser side');
  const errors = watchErrors(page);
  await furnish(page);
  // Parrot, dobermans, crocodile, lion cub, aquarium, bodyguard.
  expect((await rigs(page)).count).toBe(6);
  let sum = 0;
  for (let i = 0; i < 60; i++) {
    sum += (await rigs(page)).frameMs;
    await page.waitForTimeout(16);
  }
  expect(sum / 60).toBeLessThan(office.idles.budgetMs);
  // A rival walks in: the parrot, the dogs, the crocodile and the bodyguard glance at the door; he steps up.
  await spawnVisit(page, 'ch1_rival_encounter_club');
  await page.waitForTimeout(300);
  const now = await rigs(page);
  expect(now.looking).toBe(4);
  expect(now.stepping).toBe(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(200);
  expect((await rigs(page)).count).toBe(0);
  expect(errors).toEqual([]);
});

test('idle frames from the art pipeline replace the code loop', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough for the Phaser side');
  await furnish(page);
  const playing = await page.evaluate(() => {
    type Scene = {
      textures: { addCanvas: (k: string, c: HTMLCanvasElement) => unknown };
      idles: { rigs: { anim: { anims: { isPlaying: boolean } } | null }[] };
      sync: (force: boolean) => void;
    };
    const w = window as unknown as { __afooGame: { scene: { getScene: (k: string) => Scene } } };
    const sc = w.__afooGame.scene.getScene('office');
    for (const n of [0, 1, 2]) {
      const c = document.createElement('canvas');
      c.width = 26;
      c.height = 35;
      sc.textures.addCanvas(`office_pet_parrot_idle_${n}`, c);
    }
    sc.sync(true); // what a layout change does
    return sc.idles.rigs.filter((r) => r.anim?.anims.isPlaying).length;
  });
  expect(playing).toBe(1);
});
