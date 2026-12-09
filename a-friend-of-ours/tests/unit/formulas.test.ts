import { describe, expect, it } from 'vitest';
import * as F from '../../src/sim/formulas';

describe('§5.2 costs and income', () => {
  it('nextCost grows 15% per owned copy', () => {
    expect(F.nextCost(100, 0)).toBe(100);
    expect(F.nextCost(100, 1)).toBeCloseTo(115);
    expect(F.nextCost(100, 10)).toBeCloseTo(100 * 1.15 ** 10);
  });
  it('bulkCost equals the sum of single purchases', () => {
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += F.nextCost(15, 3 + i);
    expect(F.bulkCost(15, 3, 7)).toBeCloseTo(sum, 6);
    expect(F.bulkCost(15, 3, 0)).toBe(0);
  });
  it('maxAffordable is the largest k whose bulk cost fits', () => {
    const cash = 1000;
    const k = F.maxAffordable(cash, 15, 0);
    expect(F.bulkCost(15, 0, k)).toBeLessThanOrEqual(cash);
    expect(F.bulkCost(15, 0, k + 1)).toBeGreaterThan(cash);
    expect(F.maxAffordable(0, 15, 0)).toBe(0);
    expect(F.maxAffordable(14.99, 15, 0)).toBe(0);
    expect(F.maxAffordable(F.bulkCost(15, 2, 5), 15, 2)).toBe(5);
  });
  it('upgrades: cost ×6 each, unlocked by owned thresholds, income ×2 each', () => {
    expect(F.upgradeCost(10, 0)).toBe(120);
    expect(F.upgradeCost(10, 2)).toBe(120 * 36);
    expect(F.upgradesAvailable(0, [1, 10, 25, 50])).toBe(0);
    expect(F.upgradesAvailable(10, [1, 10, 25, 50])).toBe(2);
    expect(F.businessIncome(3, 0.1, 2)).toBeCloseTo(1.2);
    expect(F.businessIncome(-1, 5, 0)).toBe(0);
    expect(F.businessIncome(2, 1, 0, 1.5)).toBe(3);
  });
});

describe('§5.3 hustle', () => {
  it('click value = (1 + flat) × mult + income share', () => {
    expect(F.clickValue(0, 1, 0, 0.1)).toBe(1);
    expect(F.clickValue(2, 2, 100, 0.05)).toBe(11);
  });
});

describe('§6 meters', () => {
  it('suspicion target saturates toward 100', () => {
    expect(F.suspicionTarget(0, 10)).toBe(0);
    expect(F.suspicionTarget(-5, 10)).toBe(0);
    expect(F.suspicionTarget(10, 10)).toBe(50);
    expect(F.suspicionTarget(1e9, 10)).toBeCloseTo(100, 3);
  });
  it('suspicion steps toward the target and never overshoots', () => {
    expect(F.suspicionStep(0, 50, 0.1, 1)).toBeCloseTo(5);
    expect(F.suspicionStep(0, 50, 0.5, 10)).toBe(50);
    expect(F.suspicionStep(80, 20, 0.1, 1)).toBeCloseTo(74);
  });
  it('offline relaxation matches repeated one-second steps', () => {
    let v = 10;
    for (let i = 0; i < 30; i++) v = F.suspicionStep(v, 60, 0.05, 1);
    expect(F.suspicionAfter(10, 60, 0.05, 30)).toBeCloseTo(v, 9);
  });
  it('raids take a share of copies with a minimum', () => {
    expect(F.raidCopies(0, 0.25, 1)).toBe(0);
    expect(F.raidCopies(2, 0.25, 1)).toBe(1);
    expect(F.raidCopies(20, 0.25, 1)).toBe(5);
    expect(F.raidCopies(1, 0.25, 3)).toBe(1);
  });
  it('bribes cost more with level and lifetime, and cut pressure 15% per level', () => {
    expect(F.bribeWeeklyCost(100, 0, 0)).toBe(0);
    expect(F.bribeWeeklyCost(100, 1, 0)).toBe(200);
    expect(F.bribeWeeklyCost(100, 1, 3e6)).toBeCloseTo(400);
    expect(F.bribeReduction(2)).toBeCloseTo(0.3);
    expect(F.bribeReduction(-1)).toBe(0);
  });
  it('greed lowers the feds half point and raises betrayal', () => {
    expect(F.fedsHalfPoint(100, 0)).toBe(100);
    expect(F.fedsHalfPoint(100, 100)).toBeCloseTo(60);
    expect(F.betrayalMult(50)).toBe(1.5);
  });
  it('anxiety rises with suspicion over 30 and threats, eases below 30', () => {
    const p = { perTenSuspicionOver30: 1, perActiveThreat: 2, calmWhenBelow30: -1 };
    expect(F.anxietyPerMinute(50, 0, p)).toBe(2);
    expect(F.anxietyPerMinute(50, 2, p)).toBe(6);
    expect(F.anxietyPerMinute(10, 0, p)).toBe(-1);
  });
  it('coping activities lose strength with repeated use', () => {
    expect(F.toleranceFactor(0)).toBe(1);
    expect(F.toleranceFactor(2)).toBeCloseTo(0.49);
    expect(F.toleranceFactor(-3)).toBe(1);
  });
  it('fear drifts to its resting value without overshooting', () => {
    expect(F.fearStep(50, 20, 2, 1)).toBe(48);
    expect(F.fearStep(21, 20, 2, 1)).toBe(20);
    expect(F.fearStep(10, 20, 2, 1)).toBe(12);
    expect(F.fearStep(20, 20, 2, 1)).toBe(20);
  });
});

describe('§9 crew and §10 rivals', () => {
  it('wages scale with lifetime earnings', () => {
    expect(F.wageScale(0)).toBe(1);
    expect(F.wageScale(2e6)).toBeCloseTo(2 ** 0.4);
  });
  it('loyalty drifts toward its base', () => {
    expect(F.loyaltyDrift(40, 50, 1)).toBe(41);
    expect(F.loyaltyDrift(60, 50, 1)).toBe(59);
    expect(F.loyaltyDrift(49.5, 50, 1)).toBe(50);
  });
  it('rival aggression grows as the player outgrows them', () => {
    expect(F.rivalAggression(1, 1, 10, 10)).toBe(1);
    expect(F.rivalAggression(1, 1, 20, 10)).toBe(2);
    expect(F.rivalAggression(1, 2, 0, 10)).toBe(0);
  });
});

describe('§11 turf wars', () => {
  it('soldiers get pricier as the army grows', () => {
    expect(F.soldierCost(0)).toBe(300);
    expect(F.soldierCost(20)).toBeCloseTo(300 * 2 ** 1.3);
  });
  it('attack and defense strength apply their modifiers', () => {
    expect(F.attackStrength(10, 0)).toBe(10);
    expect(F.attackStrength(10, 100, 1, true, 1)).toBeCloseTo(16.5);
    expect(F.defenseStrength(4, true)).toBe(5);
    expect(F.defenseStrength(4, false, 1.5, 2)).toBe(12);
  });
  it('win probability is symmetric and bounded', () => {
    expect(F.winProbability(10, 10)).toBeCloseTo(0.5);
    expect(F.winProbability(0, 10)).toBe(0);
    expect(F.winProbability(5, 0)).toBe(1);
    expect(F.winProbability(20, 10)).toBeGreaterThan(0.5);
    expect(F.winProbability(20, 10) + F.winProbability(10, 20)).toBeCloseTo(1);
  });
  it('losses shrink for the favourite and never exceed the force', () => {
    expect(F.attackerLosses(10, 1, 1)).toBe(2);
    expect(F.attackerLosses(10, 0, 1.3)).toBe(7);
    expect(F.attackerLosses(1, 0, 1.3)).toBeLessThanOrEqual(1);
    expect(F.defenderLosses(10, 1, 1)).toBe(5);
    expect(F.defenderLosses(0, 1, 1)).toBe(0);
  });
});

describe('§5.9 offline and §12 lifestyle', () => {
  it('offline time is capped and earns at the given efficiency', () => {
    expect(F.offlineSeconds(-5, 8)).toBe(0);
    expect(F.offlineSeconds(60000, 8)).toBe(60);
    expect(F.offlineSeconds(100 * 3600000, 8)).toBe(8 * 3600);
    expect(F.offlineEarnings(10, 100, 0.5)).toBe(500);
    expect(F.offlineEarnings(-10, 100, 0.5)).toBe(0);
  });
  it('activities cost seconds of income with a floor', () => {
    expect(F.activityCost(0, 60, 50)).toBe(50);
    expect(F.activityCost(10, 60, 50)).toBe(600);
    expect(F.activityCost(10, 60, 50, 2)).toBe(1200);
  });
});
