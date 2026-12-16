// 0.4.0 §6: rival families act visibly, only during active play; panels read the same rules the wars use.
import { describe, expect, it } from 'vitest';
import { advance, STEP_MS } from '../../src/sim/tick';
import { catchUpAway } from '../../src/sim/offline';
import { dailyRivals, recordMove } from '../../src/sim/rivals';
import { blockInfo, rivalAttitude, strengthTrend, threatenedBlocks } from '../../src/sim/families';
import { rivalHitOdds } from '../../src/sim/turf';
import { blocksOwned } from '../../src/sim/helpers';
import type { GameState } from '../../src/sim/state';
import type { FactionId } from '../../src/content/types';
import { data, fresh } from './setup';

/** A mid-game state where families may move and attack: the city open, past the beat that starts attacks. */
function warTime(seed = 5): ReturnType<typeof fresh> {
  const f = fresh(seed, 'heir');
  f.s.flags.city_unlocked = true;
  f.s.chapter.beat = data.factions.ai.attacksFromBeat;
  f.s.clock.day = data.factions.ai.expandFromDay + 1;
  return f;
}

/** One of your blocks bordering a hostile family (set up if the start has none), stripped of defenders. */
function exposedBlock(s: GameState): { block: string; faction: FactionId } {
  const faction = Object.values(s.rivals).find(
    (r) => r.factionId !== s.player.factionId && r.id !== data.faction.get(s.player.factionId!)?.rivalId,
  )!.factionId;
  let block = blocksOwned(s)[0];
  if (!block) {
    block = data.city.blocks[10].id;
    s.blocks[block] = { owner: 'player', defenders: 0, safehouse: false };
  }
  const n = data.block.get(block)!.neighbors[0];
  s.blocks[n] = { owner: faction, defenders: 20, safehouse: false };
  s.blocks[block].defenders = 0;
  return { block, faction };
}

describe('family moves', () => {
  it('keeps the last moves newest first and pings the map', () => {
    const { s, ctx } = warTime();
    const fac = Object.values(s.rivals)[0].factionId;
    for (const [i, b] of ['b_0_0', 'b_1_0', 'b_2_0', 'b_3_0'].entries()) {
      s.clock.day = 10 + i;
      recordMove(s, ctx, fac, 'expand', b);
    }
    const r = Object.values(s.rivals)[0];
    expect(r.moves!.map((m) => m.blockId)).toEqual(['b_3_0', 'b_2_0', 'b_1_0']);
    expect(ctx.events.filter((e) => e.type === 'rivalMove')).toHaveLength(4);
  });

  it('an expansion makes a Herald headline in en and es', () => {
    const { s, ctx } = warTime();
    s.flags.city_unlocked = false; // no attacks, expansion only
    for (let i = 0; i < 60; i++) {
      s.clock.day += 1;
      dailyRivals(s, ctx);
    }
    const moves = ctx.events.filter((e) => e.type === 'rivalMove');
    expect(moves.length).toBeGreaterThan(0);
    const news = s.news.find((n) => !n.text.en.includes('{') && /move into/.test(n.text.en));
    expect(news?.text.es).toMatch(/se instalan en/);
  });

  it('strength history gives the trend arrow', () => {
    const { s, ctx } = warTime();
    for (let i = 0; i < 9; i++) {
      s.clock.day += 1;
      dailyRivals(s, ctx);
    }
    const r = Object.values(s.rivals)[0];
    expect(r.history!.length).toBe(data.factions.ai.historyDays);
    expect(strengthTrend(s, r)).toBe(r.strength - r.history![0]);
  });
});

describe('threats and attitude', () => {
  it('a weak border block shows the warning; enough defenders clear it', () => {
    const { s } = warTime();
    const { block, faction } = exposedBlock(s);
    const odds = rivalHitOdds(s, data, faction, block)!;
    expect(odds.pRival).toBeGreaterThanOrEqual(data.factions.ai.threatAt);
    expect(threatenedBlocks(s, data).get(block)?.faction).toBe(faction);
    s.blocks[block].defenders = 200;
    expect(threatenedBlocks(s, data).has(block)).toBe(false);
    // Before the story opens turf wars nobody is threatened.
    s.blocks[block].defenders = 0;
    s.chapter.beat = 0;
    expect(threatenedBlocks(s, data).size).toBe(0);
  });

  it('your own family is family; a recent hit makes a family hostile', () => {
    const { s } = warTime();
    const { faction } = exposedBlock(s);
    const own = Object.values(s.rivals).find((r) => r.factionId === s.player.factionId);
    if (own) expect(rivalAttitude(s, data, own)).toBe('family');
    const r = Object.values(s.rivals).find((x) => x.factionId === faction)!;
    r.moves = [{ day: s.clock.day, kind: 'took', blockId: 'b_0_0' }];
    expect(rivalAttitude(s, data, r)).toBe('hostile');
  });

  it('the block summary uses the war rules', () => {
    const { s } = warTime();
    const id = data.city.blocks.find((b) => s.blocks[b.id].owner !== 'player')!.id;
    const def = data.block.get(id)!;
    const info = blockInfo(s, data, id)!;
    const W = data.city.war;
    expect(info.lots).toBe(def.lots);
    expect(info.respect).toBeCloseTo(W.respectPerWin * (1 + def.busyness), 9);
    expect(info.heat.cops).toBeCloseTo(W.copsPerWar * (1 + def.busyness), 9);
    expect(info.capoBonusPct).toBe(15);
    expect(info.places).toEqual(data.city.places.filter((p) => p.block === id).map((p) => p.id));
  });
});

describe('nothing bad happens while the game is hidden or closed', () => {
  function badEvents(f: ReturnType<typeof fresh>): string[] {
    return f.ctx.events
      .filter(
        (e) =>
          e.type === 'rivalMove' ||
          e.type === 'raid' ||
          e.type === 'crisis' ||
          e.type === 'warResolved' ||
          (e.type === 'crew' && ['snitch', 'defect'].includes(e.kind)),
      )
      .map((e) => e.type);
  }

  /** Every bad roll primed: an exposed border, an aggressive family, a disloyal crew, heat at the raid line. */
  function primed(seed: number): ReturnType<typeof fresh> {
    const f = warTime(seed);
    exposedBlock(f.s);
    for (const r of Object.values(f.s.rivals)) r.traits = ['Reckless', 'Hothead'];
    for (const id of f.s.crew) f.s.npcs[id].loyalty = 0;
    f.s.suspicion.cops = data.agencies.thresholds.raid - 2;
    f.s.meters.greed = 100;
    return f;
  }

  it('a short tab switch (hidden steps) across a new day: no family move, raid, war or betrayal', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const f = primed(seed);
      f.s.clock.dayMs = data.economy.dayLengthMs - 5_000; // a new day falls inside the switch
      f.ctx.events.length = 0;
      expect(catchUpAway(f.s, f.ctx, 59_000)).toBeNull();
      expect(badEvents(f), `seed ${seed}`).toEqual([]);
      // Heat never rises out of sight, whatever the new day brings (§5.9).
      expect(f.s.suspicion.cops).toBeLessThanOrEqual(data.agencies.thresholds.raid - 2);
    }
  });

  it('a war in progress waits for the player to come back', () => {
    const f = primed(3);
    f.s.war = {
      blockId: 'b_0_0',
      attacker: 'player',
      defender: 'ferro',
      sent: 1,
      pWin: 0.5,
      startedMs: f.s.clock.activeMs,
      resolveAtMs: f.s.clock.activeMs + 1000,
      story: false,
    };
    catchUpAway(f.s, f.ctx, 30_000);
    expect(f.s.war).not.toBeNull();
    advance(f.s, f.ctx, STEP_MS);
    expect(f.s.war).toBeNull();
  });

  it('a long absence (offline) moves no family and fires nothing', () => {
    const f = primed(4);
    const owners = JSON.stringify(Object.values(f.s.blocks).map((b) => b.owner));
    f.ctx.events.length = 0;
    const r = catchUpAway(f.s, f.ctx, 8 * 3600_000);
    expect(r).not.toBeNull();
    expect(badEvents(f)).toEqual([]);
    expect(JSON.stringify(Object.values(f.s.blocks).map((b) => b.owner))).toBe(owners);
  });

  it('the same moments in active play do roll (the gate is the only difference)', () => {
    let rolled = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const f = primed(seed);
      f.s.clock.dayMs = data.economy.dayLengthMs - 5_000;
      f.ctx.events.length = 0;
      advance(f.s, f.ctx, 59_000, 600);
      rolled += badEvents(f).length;
    }
    expect(rolled).toBeGreaterThan(0);
  });

  it('the same seed gives the same outcomes', () => {
    const run = () => {
      const f = primed(9);
      advance(f.s, f.ctx, 4 * data.economy.dayLengthMs, 1e6);
      return JSON.stringify([f.s.blocks, f.s.rivals, f.s.news, f.s.suspicion]);
    };
    expect(run()).toBe(run());
  });
});
