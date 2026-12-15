// 0.4.0 Hustle row: ten click tiers, flat first, then a share of income per click, bought in order.
import { describe, expect, it } from 'vitest';
import { computeEconomy, hustle } from '../../src/sim/economy';
import {
  buyClickUpgrade,
  clickStats,
  clickValueAfter,
  nextClickUpgrade,
  ownedClickUpgrades,
} from '../../src/sim/hustle';
import { data, fresh } from './setup';

const ups = data.economy.click.upgrades;

describe('hustle upgrades', () => {
  it('ten tiers keep the four old names, flat steps before % steps, rising costs', () => {
    expect(ups).toHaveLength(10);
    for (const id of ['better_shoes', 'know_the_beat', 'street_rep', 'silver_tongue'])
      expect(ups.some((u) => u.id === id)).toBe(true);
    const firstPct = ups.findIndex((u) => u.effect.pct);
    expect(firstPct).toBeGreaterThan(0);
    expect(ups.slice(firstPct).every((u) => u.effect.pct && !u.effect.flat)).toBe(true);
    for (let i = 1; i < ups.length; i++) expect(ups[i].cost).toBeGreaterThan(ups[i - 1].cost);
    for (const u of ups) expect(data.office.hustleItems[u.id]).toBeDefined();
  });

  it('every tier raises $ per click by exactly what the row promised', () => {
    const { s, ctx } = fresh();
    s.cash = 1e12;
    let econ = computeEconomy(s, data);
    let last = econ.clickValue;
    for (const u of ups) {
      expect(nextClickUpgrade(s, data)?.id).toBe(u.id);
      const promised = clickValueAfter(s, data, u, econ.gross);
      expect(buyClickUpgrade(s, ctx, u.id)).toBe(true);
      econ = computeEconomy(s, data);
      expect(econ.clickValue).toBeCloseTo(promised, 6);
      expect(econ.clickValue).toBeGreaterThanOrEqual(last);
      last = econ.clickValue;
    }
    expect(nextClickUpgrade(s, data)).toBeUndefined();
    expect(ownedClickUpgrades(s, data)).toHaveLength(10);
    const st = clickStats(s, data);
    expect(st.flat).toBe(ups.reduce((a, u) => a + (u.effect.flat ?? 0), 0));
    expect(st.pct).toBeCloseTo(
      ups.reduce((a, u) => a + (u.effect.pct ?? 0), 0),
      9,
    );
  });

  it('flat tiers add dollars; % tiers add a share of gross income', () => {
    const { s, ctx } = fresh();
    s.cash = 1e12;
    const base = computeEconomy(s, data).clickValue;
    buyClickUpgrade(s, ctx, 'better_shoes');
    expect(computeEconomy(s, data).clickValue).toBe(base + 1);
    for (const u of ups.filter((x) => x.effect.flat)) buyClickUpgrade(s, ctx, u.id);
    const flatOnly = computeEconomy(s, data);
    const pctTier = nextClickUpgrade(s, data)!;
    expect(pctTier.effect.pct).toBeGreaterThan(0);
    expect(clickValueAfter(s, data, pctTier, 1000) - clickValueAfter(s, data, pctTier, 0)).toBeCloseTo(
      1000 * pctTier.effect.pct!,
      6,
    );
    expect(flatOnly.clickValue).toBeGreaterThan(base);
  });

  it('only the next tier is for sale, and it costs its price', () => {
    const { s, ctx } = fresh();
    s.cash = 1e12;
    expect(buyClickUpgrade(s, ctx, 'friends_downtown')).toBe(false);
    const before = s.cash;
    expect(buyClickUpgrade(s, ctx, 'better_shoes')).toBe(true);
    expect(before - s.cash).toBe(ups[0].cost);
    expect(buyClickUpgrade(s, ctx, 'better_shoes')).toBe(false);
    s.cash = ups[1].cost - 1;
    expect(buyClickUpgrade(s, ctx, ups[1].id)).toBe(false);
  });

  it('a click pays the shown value and reports it for the +$ floater', () => {
    const { s, ctx } = fresh();
    s.cash = 1e12;
    for (const u of ups.slice(0, 3)) buyClickUpgrade(s, ctx, u.id);
    const econ = computeEconomy(s, data);
    const before = s.cash;
    ctx.events.length = 0;
    const paid = hustle(s, ctx, econ);
    expect(paid).toBe(econ.clickValue);
    expect(s.cash - before).toBeCloseTo(paid, 6);
    expect(ctx.events).toContainEqual({ type: 'hustle', amount: paid });
  });
});
