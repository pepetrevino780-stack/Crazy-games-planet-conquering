// 0.4.0: everything bought again costs more (economy.json → escalation).
import { describe, expect, it } from 'vitest';
import * as F from '../../src/sim/formulas';
import {
  hirePrice,
  nextWage,
  roleCount,
  safehousePrice,
  soldierHeldMult,
  bribeMult,
  activityTierMult,
} from '../../src/sim/prices';
import { hireCrew } from '../../src/sim/crew';
import { quoteBuy, wagesPerDay } from '../../src/sim/economy';
import { bribeCost } from '../../src/sim/meters';
import { soldierPrice } from '../../src/sim/turf';
import { data, fresh } from './setup';

const E = data.economy.escalation;

describe('crew hires and wages escalate per member of the same role', () => {
  it('Muscle ×1.35 and Bookkeeper ×1.5 per hire already on the crew', () => {
    expect(E.hire.growth).toMatchObject({ muscle: 1.35, earner: 1.35, bookkeeper: 1.5, lawyer: 1.5 });
    const { s, ctx } = fresh();
    s.cash = 1e9;
    const base = data.role.get('muscle')!.hireCost;
    const start = roleCount(s, 'muscle'); // some origins start with muscle on the crew
    const paid: number[] = [];
    for (let i = 0; i < 4; i++) {
      const before = s.cash;
      expect(hirePrice(s, data, 'muscle')).toBe(Math.round(base * Math.pow(1.35, start + i)));
      hireCrew(s, ctx, 'muscle');
      paid.push(before - s.cash);
    }
    expect(roleCount(s, 'muscle')).toBe(start + 4);
    expect(paid[3]).toBeGreaterThan(paid[2]);
    expect(paid[2]).toBeGreaterThan(paid[1]);
    // Earners are counted on their own.
    expect(hirePrice(s, data, 'earner')).toBe(
      Math.round(data.role.get('earner')!.hireCost * Math.pow(1.35, roleCount(s, 'earner'))),
    );
  });

  it('each extra member of a role is paid ×1.1 over the one before', () => {
    const { s, ctx } = fresh();
    s.cash = 1e9;
    hireCrew(s, ctx, 'muscle');
    const one = wagesPerDay(s, data);
    const n = roleCount(s, 'muscle');
    expect(nextWage(s, data, 'muscle')).toBeCloseTo(
      data.role.get('muscle')!.wagePerDay * Math.pow(1.1, n),
      6,
    );
    hireCrew(s, ctx, 'muscle');
    const two = wagesPerDay(s, data);
    // Traits change wages per person, so compare the second member's share against its own trait-free base.
    expect(two).toBeGreaterThan(one);
    expect(E.hire.wageGrowth).toBe(1.1);
  });
});

describe('soldiers, safehouses, bribes and activities escalate', () => {
  it('soldiers and safehouses cost more per block held, safehouses also per one built', () => {
    const { s } = fresh();
    const p0 = soldierPrice(s, data);
    const h0 = safehousePrice(s, data);
    const mine = Object.keys(s.blocks)
      .filter((id) => s.blocks[id].owner !== 'player')
      .slice(0, 5);
    for (const id of mine) s.blocks[id].owner = 'player';
    expect(soldierHeldMult(s, data)).toBeGreaterThan(1);
    expect(soldierPrice(s, data)).toBeGreaterThan(p0);
    expect(safehousePrice(s, data)).toBeGreaterThan(h0);
    const h1 = safehousePrice(s, data);
    s.blocks[mine[0]].safehouse = true;
    expect(safehousePrice(s, data)).toBeCloseTo(h1 * E.safehouse.perOwned, -1);
  });

  it('bribes cost more with rank and with heat above heatFrom', () => {
    const { s } = fresh();
    s.suspicion.cops = 0;
    const low = bribeCost(s, data, 'cops', 1);
    s.player.rankIndex = 2;
    expect(bribeCost(s, data, 'cops', 1)).toBeCloseTo(low * (1 + 2 * E.bribe.perRank), 6);
    s.suspicion.cops = E.bribe.heatFrom + 20;
    expect(bribeMult(s, data, 'cops')).toBeCloseTo((1 + 2 * E.bribe.perRank) * (1 + 20 * E.bribe.perHeat), 6);
  });

  it('activities step up with the income tier', () => {
    expect(F.incomeTier(5)).toBe(0);
    expect(F.incomeTier(50)).toBe(1);
    expect(F.incomeTier(5000)).toBe(3);
    expect(activityTierMult(data, 5000)).toBeCloseTo(1 + 3 * E.activity.perTier, 6);
  });

  it('rackets keep ×1.15 per copy', () => {
    const { s } = fresh();
    s.cash = 1e9;
    const a = quoteBuy(s, data, 'numbers', 1).cost;
    s.businesses.numbers.owned = 1;
    expect(quoteBuy(s, data, 'numbers', 1).cost / a).toBeCloseTo(data.economy.costGrowth, 6);
  });

  it('formulas', () => {
    expect(F.repeatCost(100, 1.5, 2)).toBe(225);
    expect(F.perHeldMult(0.1, 3)).toBeCloseTo(1.3, 9);
    expect(F.bribeEscalation(1, 60, 0.25, 40, 0.01)).toBeCloseTo(1.25 * 1.2, 9);
  });
});
