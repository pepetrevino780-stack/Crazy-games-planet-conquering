// SPEC §15.1: the office draws at the largest integer scale, unless that leaves more than 30% of the stage empty.
import { describe, expect, it } from 'vitest';
import { OFFICE_H, OFFICE_MAX_EMPTY, OFFICE_W, officeScale } from '../../src/scenes/officeArt';

const empty = (vw: number, vh: number, k: number) => 1 - (k * OFFICE_W * k * OFFICE_H) / (vw * vh);

describe('office scale', () => {
  it('keeps the integer scale when it fills the stage well', () => {
    expect(officeScale(1408, 936)).toBe(3); // 1920 × 1080 desktop: 27% empty
    expect(officeScale(776, 564)).toBe(2); // 1280 × 720 desktop
    expect(officeScale(384, 280)).toBe(1);
  });

  it('scales up to fit, not an integer, when ×1 would leave more than 30% empty', () => {
    expect(empty(700, 450, 1)).toBeGreaterThan(OFFICE_MAX_EMPTY);
    const k = officeScale(700, 450);
    expect(k).toBeCloseTo(450 / OFFICE_H, 6);
    expect(Math.round(OFFICE_W * k)).toBeLessThanOrEqual(700);
    expect(Math.round(OFFICE_H * k)).toBeLessThanOrEqual(450);
  });

  it('does the same above ×1, and never shrinks below 1', () => {
    const k = officeScale(1100, 620); // ×2 would leave 37% empty
    expect(empty(1100, 620, 2)).toBeGreaterThan(OFFICE_MAX_EMPTY);
    expect(k).toBeCloseTo(Math.min(1100 / OFFICE_W, 620 / OFFICE_H), 6);
    expect(officeScale(300, 200)).toBe(1);
    expect(officeScale(0, 0)).toBe(1);
  });

  it('only fills by fitting: the art never overflows the stage', () => {
    for (const [w, h] of [
      [500, 900],
      [1000, 300],
      [1216, 600],
      [433, 700],
    ]) {
      const k = officeScale(w, h);
      if (k > 1) {
        expect(OFFICE_W * k).toBeLessThanOrEqual(w + 1e-9);
        expect(OFFICE_H * k).toBeLessThanOrEqual(h + 1e-9);
      }
    }
  });
});
