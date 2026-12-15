// City map zoom (0.4.0 §7): integer device-pixel scales at every level, the view kept through a rotation and a
// reload, clamped panning, and wheel / double-click zoom on desktop. Fresh browser profile per test (no save).
import { expect, test, type Page } from '@playwright/test';
import { answerVisit, newGame, watchErrors } from './helpers';

interface Cam {
  level: number;
  zoom: number;
  fit: number;
  cx: number;
  cy: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The City camera as the scene has it, plus the fit scale for the canvas size right now. */
async function cam(page: Page): Promise<Cam> {
  return page.evaluate(() => {
    type Scene = {
      cameras: { main: { zoom: number; midPoint: { x: number; y: number }; worldView: DOMRect } };
      scale: { width: number; height: number };
    };
    const game = (window as unknown as { __afooGame: { scene: { getScene: (k: string) => Scene } } })
      .__afooGame;
    const sc = game.scene.getScene('city');
    const c = sc.cameras.main;
    const fit = Math.max(1, Math.floor(Math.min(sc.scale.width / 384, sc.scale.height / 280)));
    const level = Number(document.getElementById('city-zoom')?.dataset.level ?? 0);
    const v = c.worldView;
    return {
      level,
      zoom: c.zoom,
      fit,
      cx: c.midPoint.x,
      cy: c.midPoint.y,
      x: v.x,
      y: v.y,
      w: v.width,
      h: v.height,
    };
  });
}

async function openCity(page: Page): Promise<void> {
  await page.evaluate(() =>
    (window as unknown as { __afoo: { dispatch: (a: unknown) => void } }).__afoo.dispatch({
      type: 'debug',
      debug: { op: 'flag', name: 'city_unlocked', value: true },
    }),
  );
  await page.click('#tab-city');
  await expect(page.locator('#city-zoom')).toBeVisible();
  await page.waitForTimeout(300);
}

const LEVELS = [1, 2, 3, 4];

test('zoom levels are integer scales and the view survives a rotation and a reload', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'desktop-small', 'checked at 1280×720, 390×844 and 844×390');
  const errors = watchErrors(page);
  await newGame(page);
  await answerVisit(page);
  await openCity(page);
  let c = await cam(page);
  expect(c.level).toBe(1);
  expect(c.zoom).toBe(c.fit);
  await expect(page.locator('#city-zoom-out')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('#city-minimap')).toHaveCount(0);
  for (const level of [2, 3, 4]) {
    await page.click('#city-zoom-in');
    await page.waitForTimeout(150);
    c = await cam(page);
    expect(c.level).toBe(level);
    expect(Number.isInteger(c.zoom)).toBe(true);
    expect(c.zoom).toBe(c.fit * LEVELS[level - 1]);
  }
  await expect(page.locator('#city-zoom-in')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('#city-minimap')).toBeVisible();
  await page.click('#city-zoom-out');
  await page.waitForTimeout(150);
  // Jump to the top-left corner from the minimap: the view clamps to the map's edge.
  const mm = (await page.locator('#city-minimap canvas').boundingBox())!;
  await page.mouse.click(mm.x + 2, mm.y + 2);
  await page.waitForTimeout(150);
  c = await cam(page);
  expect(c.level).toBe(3);
  expect(c.x).toBeCloseTo(0, 0);
  expect(c.y).toBeCloseTo(0, 0);
  const before = c;
  // Rotate: same level, still an integer scale, still clamped to the same corner.
  const vp = page.viewportSize()!;
  await page.setViewportSize({ width: vp.height, height: vp.width });
  await page.waitForTimeout(600);
  c = await cam(page);
  expect(c.level).toBe(3);
  expect(Number.isInteger(c.zoom)).toBe(true);
  expect(c.zoom).toBe(c.fit * LEVELS[2]);
  expect(c.x).toBeCloseTo(0, 0);
  expect(c.y).toBeCloseTo(0, 0);
  // Rotate back: the very same view as before.
  await page.setViewportSize(vp);
  await page.waitForTimeout(600);
  c = await cam(page);
  expect(c.zoom).toBe(before.zoom);
  expect(c.cx).toBeCloseTo(before.cx, 0);
  expect(c.cy).toBeCloseTo(before.cy, 0);
  // A reload finds the map where it was left.
  await page.reload();
  await page.click('#btn-continue');
  if (await page.locator('#away-collect').count()) await page.click('#away-collect');
  await page.click('#tab-city');
  await expect(page.locator('#city-zoom')).toHaveAttribute('data-level', '3');
  await page.waitForTimeout(300);
  c = await cam(page);
  expect(c.zoom).toBe(c.fit * LEVELS[2]);
  await page.click('#city-zoom-fit');
  await page.waitForTimeout(150);
  c = await cam(page);
  expect(c.level).toBe(1);
  expect(c.zoom).toBe(c.fit);
  expect(errors).toEqual([]);
});

test('wheel, double-click and drag on the map, with the edges clamped', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'mouse wheel and double-click: desktop');
  const errors = watchErrors(page);
  await newGame(page);
  await answerVisit(page);
  await openCity(page);
  const box = (await page.locator('.stage.city canvas').boundingBox())!;
  const mid = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(300);
  let c = await cam(page);
  expect(c.level).toBe(2);
  expect(c.zoom).toBe(c.fit * 2);
  await page.mouse.dblclick(mid.x, mid.y);
  await page.waitForTimeout(400);
  c = await cam(page);
  expect(c.level).toBe(3);
  // Drag toward the bottom-right corner, three long strokes inside the map: the view stops at its edge.
  for (let k = 0; k < 3; k++) {
    // From the middle of the map (clear of the zoom buttons and the toasts) toward its top-left corner.
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.75);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(200);
  c = await cam(page);
  expect(c.x + c.w).toBeCloseTo(384, 0);
  expect(c.y + c.h).toBeCloseTo(280, 0);
  expect(c.zoom).toBe(c.fit * 3);
  // A drag never selects a block.
  await expect(page.locator('#city-panel')).toHaveCount(0);
  expect(errors).toEqual([]);
});
