// City map zoom (0.4.0 §7): integer scales in device pixels, clamped edges, the point under the finger stays put,
// detail by level, and a 2× map art drops in with no code change.
import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/content/load';
import {
  artRatio,
  clampCenter,
  detailAt,
  fitZoom,
  viewRect,
  zoomAround,
  zoomAt,
  type MapGeom,
} from '../../src/scenes/cityZoom';

const data = loadGameData('portal12');
const V = data.city.view;
const [W, H] = data.city.map.native;
const native: MapGeom = { w: W, h: H, r: 1 };

describe('city zoom', () => {
  it('every level is a whole number of device pixels per map pixel, at any canvas size', () => {
    for (const [vw, vh] of [
      [790, 575],
      [1170, 852],
      [390, 284],
      [2532, 1170],
      [300, 200],
    ]) {
      const fit = fitZoom(vw, vh, native);
      expect(Number.isInteger(fit)).toBe(true);
      expect(fit).toBeGreaterThanOrEqual(1);
      // Fit shows the whole map (or is the 1× floor on a canvas smaller than the map).
      if (vw >= W && vh >= H) expect(W * fit <= vw && H * fit <= vh).toBe(true);
      V.levels.forEach((_, i) => expect(Number.isInteger(zoomAt(i + 1, V.levels, fit))).toBe(true));
      expect(zoomAt(1, V.levels, fit)).toBe(fit);
    }
  });

  it('a 2× map from the manifest draws a whole number of device pixels per texel', () => {
    expect(artRatio([W, H], { w: W, h: H })).toBe(1);
    expect(artRatio([W, H], { w: W * 2, h: H * 2 })).toBe(2);
    expect(artRatio([W, H], undefined)).toBe(1);
    const double: MapGeom = { w: W, h: H, r: 2 };
    for (const [vw, vh] of [
      [790, 575],
      [1170, 852],
      [1600, 1200],
    ]) {
      const fit = fitZoom(vw, vh, double);
      expect(fit % 2).toBe(0);
      V.levels.forEach((_, i) => expect(zoomAt(i + 1, V.levels, fit) % 2).toBe(0));
    }
  });

  it('levels clamp to the table: below fit is fit, past the last is the last', () => {
    expect(zoomAt(0, V.levels, 2)).toBe(2);
    expect(zoomAt(99, V.levels, 2)).toBe(2 * V.levels[V.levels.length - 1]);
  });

  it('edges are clamped when zoomed in, and the map is centred when it fits', () => {
    expect(clampCenter(10, 10, 2, 790, 575, native)).toEqual({ cx: W / 2, cy: H / 2 });
    expect(clampCenter(NaN, NaN, 8, 790, 575, native)).toEqual({ cx: W / 2, cy: H / 2 });
    const z = 8;
    const c = clampCenter(-500, 9999, z, 790, 575, native);
    const r = viewRect(c.cx, c.cy, z, 790, 575, native);
    expect(r.x).toBeCloseTo(0);
    expect(r.y + r.h).toBeCloseTo(H);
  });

  it('wheel and pinch keep the map point under the pointer still', () => {
    const vw = 790;
    const vh = 575;
    const before = { cx: 150, cy: 120 };
    const px = 600;
    const py = 100;
    const under = (cx: number, cy: number, z: number) => ({
      x: cx + (px - vw / 2) / z,
      y: cy + (py - vh / 2) / z,
    });
    const a = under(before.cx, before.cy, 4);
    const after = zoomAround(before.cx, before.cy, 4, 6, px, py, vw, vh);
    const b = under(after.cx, after.cy, 6);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it('detail grows with zoom: fit has districts only, ×2 names and borders, ×3 places, defenders and life', () => {
    const fit = detailAt(1, V);
    expect(fit.districts).toBe(true);
    expect(fit.streetNames || fit.placeNames || fit.defenders || fit.life || fit.borders).toBe(false);
    const x2 = detailAt(2, V);
    expect(x2.borders && x2.streetNames && x2.districtNames).toBe(true);
    expect(x2.placeNames || x2.life).toBe(false);
    const x3 = detailAt(3, V);
    expect(x3.placeNames && x3.defenders && x3.life).toBe(true);
  });

  it('the view data is sane: levels climb from 1, ambient life stays on the map', () => {
    expect(V.levels[0]).toBe(1);
    V.levels.slice(1).forEach((l, i) => expect(l).toBeGreaterThan(V.levels[i]));
    for (const [x, y] of V.life.smoke) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(W);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(H);
    }
    expect(V.budgetMs).toBeLessThanOrEqual(1);
  });
});
