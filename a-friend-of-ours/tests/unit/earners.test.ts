// 0.4.0 §5: the Earner picker shows what an Earner adds on each racket; the sim must pay exactly that.
import { describe, expect, it } from 'vitest';
import { reduce } from '../../src/sim/reducer';
import { computeEconomy } from '../../src/sim/economy';
import { bestEarnerTarget, earnerGain, earnerOptions } from '../../src/sim/earners';
import { hireCrew } from '../../src/sim/crew';
import { data, fresh } from './setup';

function owning(): ReturnType<typeof fresh> {
  const f = fresh(3, 'heir');
  const { s, ctx } = f;
  s.cash = 1e9;
  for (const [id, n] of [
    ['protection', 30],
    ['numbers', 12],
    ['bar', 6],
    ['laundromat', 4],
  ] as const) {
    s.businesses[id].owned = n;
    s.unlocked[`biz:${id}`] = true;
  }
  s.businesses.numbers.upgrades = 1;
  void ctx;
  return f;
}

function newEarner(f: ReturnType<typeof fresh>): string {
  const id = hireCrew(f.s, f.ctx, 'earner');
  expect(id).toBeTruthy();
  return id!;
}

describe('Earner picker', () => {
  it('lists every owned racket type, each gain matching the income after reassigning', () => {
    const f = owning();
    const id = newEarner(f);
    const opts = earnerOptions(f.s, data, id);
    const owned = computeEconomy(f.s, data).rows.filter((r) => r.owned > 0);
    expect(opts.map((o) => o.id).sort()).toEqual(owned.map((r) => r.def.id).sort());
    // His contribution: income with him nowhere vs. with him on each racket, measured by really moving him.
    const npc = f.s.npcs[id];
    const keep = npc.assignment;
    npc.assignment = undefined;
    const base = computeEconomy(f.s, data).netPerSec;
    npc.assignment = keep;
    for (const o of opts) {
      expect(reduce(f.s, f.ctx, { type: 'assignCrew', npcId: id, target: o.id })).toBe(true);
      const econ = computeEconomy(f.s, data);
      expect(econ.netPerSec - base).toBeCloseTo(o.gain, 6);
      expect(earnerGain(f.s, data, id)).toBeCloseTo(o.gain, 6);
      const row = econ.byId.get(o.id)!;
      expect((row.gross - row.skim) / (row.owned * row.def.lots)).toBeCloseTo(o.perLot, 6);
    }
  });

  it('reading the picker leaves the state as it was', () => {
    const f = owning();
    const id = newEarner(f);
    const before = JSON.stringify(f.s);
    earnerOptions(f.s, data, id);
    earnerGain(f.s, data, id);
    expect(JSON.stringify(f.s)).toBe(before);
  });

  it('a new Earner starts on Best money, which is the biggest gain; Least heat is the coolest that pays', () => {
    const f = owning();
    const id = newEarner(f);
    const opts = earnerOptions(f.s, data, id);
    const best = opts.find((o) => o.best)!;
    expect(best.gain).toBe(Math.max(...opts.map((o) => o.gain)));
    expect(f.s.npcs[id].assignment).toBe(best.id);
    expect(bestEarnerTarget(f.s, data, id)).toBe(best.id);
    const cool = opts.find((o) => o.leastHeat)!;
    expect(cool.gain).toBeGreaterThan(0);
    for (const o of opts.filter((x) => x.gain > 0)) expect(cool.heat).toBeLessThanOrEqual(o.heat);
    // The laundromat is a front (negative pressure): the coolest racket here.
    expect(cool.id).toBe('laundromat');
    expect(opts.filter((o) => o.current)).toHaveLength(1);
  });

  it('reassigning is free', () => {
    const f = owning();
    const id = newEarner(f);
    const cash = f.s.cash;
    reduce(f.s, f.ctx, { type: 'assignCrew', npcId: id, target: 'bar' });
    expect(f.s.npcs[id].assignment).toBe('bar');
    expect(f.s.cash).toBe(cash);
  });

  it('the boost is the role data (+25%)', () => {
    expect(data.role.get('earner')!.effect.assignBusinessIncomeMult).toBe(1.25);
    const f = owning();
    const id = newEarner(f);
    reduce(f.s, f.ctx, { type: 'assignCrew', npcId: id, target: 'bar' });
    const o = earnerOptions(f.s, data, id).find((x) => x.id === 'bar')!;
    const traits = f.s.npcs[id].traits.reduce((m, tr) => m * (data.trait.get(tr)?.incomeMult ?? 1), 1);
    const others = Object.values(f.s.npcs).filter(
      (n) => n.id !== id && n.role === 'earner' && n.status === 'active' && n.assignment === 'bar',
    );
    if (!others.length && f.s.npcs[id].loyalty >= data.crew.loyalty.skimBelow)
      expect(o.gain).toBeCloseTo((o.perSec / (1.25 * traits)) * (1.25 * traits - 1), 6);
  });
});
