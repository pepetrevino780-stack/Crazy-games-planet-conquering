import { describe, expect, it } from 'vitest';
import { attackBlockReason, attackOdds, resolveWar, startAttack } from '../../src/sim/turf';
import { dailyCrew, payWages } from '../../src/sim/crew';
import { blocksOwned } from '../../src/sim/helpers';
import { data, fresh } from './setup';

function cityGame(seed = 1) {
  const f = fresh(seed);
  f.s.flags.city_unlocked = true;
  f.s.soldiers = 50;
  const target = data.city.blocks.find(
    (b) => f.s.blocks[b.id].owner === 'neutral' && b.neighbors.some((n) => f.s.blocks[n]?.owner === 'player'),
  );
  if (!target) throw new Error('no neutral neighbour');
  return { ...f, target: target.id };
}

describe('turf wars (§11)', () => {
  it('explains why a block cannot be attacked', () => {
    const { s } = fresh();
    const mine = blocksOwned(s)[0];
    expect(attackBlockReason(s, data, 'nope')).toBe('unknown');
    expect(attackBlockReason(s, data, mine)).toBe('city_locked');
    s.flags.city_unlocked = true;
    expect(attackBlockReason(s, data, mine)).toBe('own');
    const far = data.city.blocks.find(
      (b) => s.blocks[b.id].owner === 'neutral' && !b.neighbors.some((n) => s.blocks[n]?.owner === 'player'),
    );
    if (far) expect(attackBlockReason(s, data, far.id)).toBe('not_adjacent');
  });
  it('sending more soldiers improves the odds', () => {
    const { s, target } = cityGame();
    s.blocks[target].defenders = 5;
    expect(attackOdds(s, data, target, 20).pWin).toBeGreaterThan(attackOdds(s, data, target, 5).pWin);
  });
  it('a won war hands over the block with a garrison and pays respect', () => {
    const { s, ctx, target } = cityGame();
    s.blocks[target].defenders = 0;
    const respect = s.respect;
    expect(startAttack(s, ctx, target, 10)).toBe(true);
    expect(s.soldiers).toBe(40);
    expect(attackBlockReason(s, data, target)).toBe('war_in_progress');
    const r = resolveWar(s, ctx);
    expect(r?.won).toBe(true);
    expect(s.blocks[target].owner).toBe('player');
    expect(s.blocks[target].defenders).toBe(r?.garrison);
    expect(s.soldiers + (r?.garrison ?? 0) + (r?.lossesPlayer ?? 0)).toBe(50);
    expect(s.respect).toBeGreaterThan(respect);
    expect(s.war).toBeNull();
    expect(ctx.events.some((e) => e.type === 'warResolved')).toBe(true);
  });
  it('a lost war keeps the block and brings survivors home', () => {
    const { s, ctx, target } = cityGame();
    s.blocks[target].defenders = 1000;
    startAttack(s, ctx, target, 2);
    const r = resolveWar(s, ctx);
    expect(r?.won).toBe(false);
    expect(s.blocks[target].owner).toBe('neutral');
    expect(s.soldiers).toBe(48 + 2 - (r?.lossesPlayer ?? 0));
  });
  it('refuses an attack with nobody to send', () => {
    const { s, ctx, target } = cityGame();
    s.soldiers = 0;
    expect(startAttack(s, ctx, target, 5)).toBe(false);
  });
});

describe('wages and loyalty (§9)', () => {
  it('pays wages from cash, or reports they went unpaid', () => {
    const { s, ctx } = fresh();
    s.cash = 100;
    expect(payWages(s, ctx, 40)).toBe(true);
    expect(s.cash).toBe(60);
    expect(payWages(s, ctx, 400)).toBe(false);
    expect(s.cash).toBe(60);
    expect(ctx.events.some((e) => e.type === 'toast' && e.key === 'toast.wages_unpaid')).toBe(true);
    expect(payWages(s, ctx, 0)).toBe(true);
  });
  it('paid crew warm up, unpaid crew cool off', () => {
    const paid = fresh();
    const unpaid = fresh();
    for (const f of [paid, unpaid]) {
      f.s.meters.anxiety = 0;
      f.s.npcs.sal.loyalty = f.s.npcs.sal.baseLoyalty;
    }
    dailyCrew(paid.s, paid.ctx, true);
    dailyCrew(unpaid.s, unpaid.ctx, false);
    expect(paid.s.npcs.sal.loyalty).toBeGreaterThan(unpaid.s.npcs.sal.loyalty);
    expect(unpaid.s.npcs.sal.unpaidDays).toBe(1);
    expect(paid.s.npcs.sal.unpaidDays).toBe(0);
  });
  it('expired tags fall off and jail terms end', () => {
    const { s, ctx } = fresh();
    s.npcs.sal.tags.push({ tag: 'owed', untilDay: s.clock.day });
    s.npcs.sal.status = 'jailed';
    s.npcs.sal.jailedUntilDay = s.clock.day;
    dailyCrew(s, ctx, true);
    expect(s.npcs.sal.tags.some((t) => t.tag === 'owed')).toBe(false);
    expect(s.npcs.sal.status).toBe('active');
  });
  it('disloyal crew can defect, more so with high greed', () => {
    let defectedLow = 0;
    let defectedHigh = 0;
    for (let seed = 1; seed <= 300; seed++) {
      for (const greed of [0, 100]) {
        const { s, ctx } = fresh(seed);
        s.npcs.sal.loyalty = 0;
        s.npcs.sal.baseLoyalty = 0;
        s.meters.greed = greed;
        dailyCrew(s, ctx, false);
        if (s.npcs.sal.status !== 'defected') continue;
        if (greed) defectedHigh++;
        else defectedLow++;
      }
    }
    expect(defectedLow).toBeGreaterThan(0);
    expect(defectedHigh).toBeGreaterThan(defectedLow);
  });
});
