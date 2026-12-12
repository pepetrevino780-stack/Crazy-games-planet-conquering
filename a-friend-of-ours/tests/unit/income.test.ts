// One income number everywhere (cash panel, Operation header, street chips), and the strip scale rule
// (docs/STRIPS.md): ×2 is the floor on desktop and phones, whatever the pixel ratio; only short landscape drops to ×1.
import { describe, expect, it } from 'vitest';
import { computeEconomy, incomeSummary, rowIncome } from '../../src/sim/economy';
import { reduce } from '../../src/sim/reducer';
import { FIT_FULL, FIT_SHORT, stripScale } from '../../src/ui/strips/placement';
import { data, fresh } from './setup';

describe('income summary', () => {
  it('is the sum of the street chips, and income minus costs is the sim net', () => {
    const { s, ctx } = fresh();
    s.cash = 1e7;
    reduce(s, ctx, { type: 'buyBusiness', id: 'protection', mode: 10 });
    for (let i = 0; i < 3; i++) reduce(s, ctx, { type: 'buyBusiness', id: 'numbers', mode: 1 });
    reduce(s, ctx, { type: 'hireCrew', roleId: 'muscle' });
    const econ = computeEconomy(s, data);
    const inc = incomeSummary(econ, data);
    const chips = econ.rows.reduce((a, r) => a + rowIncome(r), 0);
    expect(inc.incomePerSec).toBeCloseTo(chips, 9);
    expect(inc.costsPerSec).toBeGreaterThan(0);
    expect(inc.netPerSec).toBeCloseTo(econ.netPerSec, 9);
    expect(inc.copies).toBe(13);
  });
});

describe('strip scale', () => {
  it('never goes below ×2 on desktop and phones', () => {
    expect(stripScale(FIT_FULL, 0.9)).toBe(2); // a browser zoomed to 90 %: was ×1 (44 px)
    expect(stripScale(FIT_FULL, 0.75)).toBe(2);
    expect(stripScale(FIT_FULL, 1)).toBe(2);
    expect(stripScale(FIT_FULL, 1.25)).toBe(2);
    expect(stripScale(FIT_FULL, 2)).toBe(4);
    expect(stripScale(FIT_FULL, 3)).toBe(6);
  });
  it('drops to ×1 only in short landscape', () => {
    expect(stripScale(FIT_SHORT, 1)).toBe(1);
    expect(stripScale(FIT_SHORT, 2)).toBe(3);
  });
});
