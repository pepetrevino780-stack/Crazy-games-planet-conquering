// Muscle grades and squads (0.4.0 §11): rolled grades match the data's odds, top dollar costs double for better
// odds, every five Muscle form a squad whose bonus stops below five, the attack odds use squad strength, the same
// seed gives the same crew, and nothing about it happens while away.
import { describe, expect, it } from 'vitest';
import { hireCrew, fireCrew, promoteCapo } from '../../src/sim/crew';
import {
  forceMult,
  guardMult,
  hireOdds,
  hurtInFight,
  maxSquads,
  memberStrength,
  postSquad,
  setSquadChief,
  settleSquads,
  squadActive,
  squadName,
  squadOf,
  squadStrength,
} from '../../src/sim/squads';
import { hirePrice, topDollarPrice } from '../../src/sim/prices';
import { attackOdds, rivalHitOdds } from '../../src/sim/turf';
import { reduce } from '../../src/sim/reducer';
import { step } from '../../src/sim/tick';
import * as F from '../../src/sim/formulas';
import type { GameState } from '../../src/sim/state';
import type { SimContext } from '../../src/sim/context';
import { data, fresh as freshGame } from './setup';

/** The veteran starts with no crew, so every Muscle here is a hire. */
const fresh = (seed = 1) => freshGame(seed, 'veteran');

const M = data.crew.muscle;

function hireMany(s: GameState, ctx: SimContext, n: number, topDollar = false): string[] {
  s.cash = 1e12;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = hireCrew(s, ctx, 'muscle', topDollar);
    if (id) out.push(id);
  }
  return out;
}

/** Share of each grade over many first hires, each from its own seed. */
function rolled(topDollar: boolean, rank = 0, seeds = 4000): number[] {
  const n = [0, 0, 0];
  for (let seed = 1; seed <= seeds; seed++) {
    const { s, ctx } = fresh(seed);
    s.player.rankIndex = rank;
    const [id] = hireMany(s, ctx, 1, topDollar);
    n[M.grades.findIndex((g) => g.id === s.npcs[id].grade)] += 1;
  }
  return n.map((x) => x / seeds);
}

describe('muscle grades', () => {
  it('regular hires roll the data odds (70/25/5)', () => {
    const got = rolled(false);
    M.odds.regular.forEach((p, i) => expect(Math.abs(got[i] - p)).toBeLessThan(0.025));
  });

  it('top dollar rolls its better odds (50/40/10) and costs double', () => {
    const got = rolled(true);
    M.odds.topDollar.forEach((p, i) => expect(Math.abs(got[i] - p)).toBeLessThan(0.025));
    const { s } = fresh(1);
    expect(topDollarPrice(s, data)).toBe(Math.round(hirePrice(s, data, 'muscle') * M.topDollarCostMult));
  });

  it('odds improve slightly with rank and always sum to 1', () => {
    const { s } = fresh(1);
    const base = hireOdds(s, data, false);
    s.player.rankIndex = 2;
    const capo = hireOdds(s, data, false);
    expect(capo[1]).toBeCloseTo(base[1] + 2 * M.rankShift.tough, 9);
    expect(capo[2]).toBeCloseTo(base[2] + 2 * M.rankShift.heavy, 9);
    expect(capo[0]).toBeLessThan(base[0]);
    for (const o of [base, capo]) expect(o[0] + o[1] + o[2]).toBeCloseTo(1, 9);
    expect(F.rollGradeIndex([0.7, 0.25, 0.05], 0.69)).toBe(0);
    expect(F.rollGradeIndex([0.7, 0.25, 0.05], 0.7)).toBe(1);
    expect(F.rollGradeIndex([0.7, 0.25, 0.05], 0.96)).toBe(2);
  });

  it('a heavy hitter comes with a heavy-only trait; other hires never do', () => {
    let heavy = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const { s, ctx } = fresh(seed);
      for (const id of hireMany(s, ctx, 3, true)) {
        const n = s.npcs[id];
        const has = n.traits.some((t) => M.heavyTraits.includes(t));
        expect(has, `${seed} ${n.grade}`).toBe(n.grade === 'heavy');
        if (n.grade === 'heavy') heavy++;
      }
    }
    expect(heavy).toBeGreaterThan(0);
  });

  it('the grade multiplies the men a hire brings', () => {
    const { s, ctx } = fresh(3);
    const [id] = hireMany(s, ctx, 1);
    const n = s.npcs[id];
    for (const g of M.grades) {
      n.grade = g.id;
      expect(memberStrength(s, data, n)).toBeCloseTo(3 * g.mult, 9);
    }
  });

  it('the same seed gives the same crew, grades and squads', () => {
    const run = () => {
      const { s, ctx } = fresh(42);
      hireMany(s, ctx, 7, true);
      return JSON.stringify({ npcs: s.crew.map((id) => [s.npcs[id].name, s.npcs[id].grade]), q: s.squads });
    };
    expect(run()).toBe(run());
  });

  it('hiring is cash only: no cash, no hire', () => {
    const { s, ctx } = fresh(1);
    s.cash = topDollarPrice(s, data) - 1;
    expect(hireCrew(s, ctx, 'muscle', true)).toBeNull();
    expect(hireCrew(s, ctx, 'earner', true)).toBeNull();
  });
});

describe('squads', () => {
  it('five Muscle form a squad; the bonus applies at five and stops below five', () => {
    const { s, ctx } = fresh(5);
    const ids = hireMany(s, ctx, 4);
    expect(s.squads ?? []).toHaveLength(0);
    ids.push(...hireMany(s, ctx, 1));
    expect(s.squads).toHaveLength(1);
    const q = s.squads![0];
    expect(q.members).toHaveLength(5);
    expect(squadActive(s, data, q)).toBe(true);
    const n = s.npcs[ids[0]];
    const full = memberStrength(s, data, n);
    expect(full).toBeCloseTo(3 * M.grades.find((g) => g.id === (n.grade ?? 'regular'))!.mult * 1.25, 9);
    fireCrew(s, ctx, ids[4]);
    expect(s.squads![0].members).toHaveLength(4);
    expect(squadActive(s, data, s.squads![0])).toBe(false);
    expect(memberStrength(s, data, n)).toBeCloseTo(full / 1.25, 9);
    // A new hire refills it and the bonus is back.
    hireMany(s, ctx, 1);
    expect(s.squads).toHaveLength(1);
    expect(squadActive(s, data, s.squads![0])).toBe(true);
  });

  it('the chief is the best grade unless the player picks someone, and names the squad', () => {
    const { s, ctx } = fresh(6);
    const ids = hireMany(s, ctx, 5);
    ids.forEach((id) => (s.npcs[id].grade = 'regular'));
    s.npcs[ids[3]].grade = 'heavy';
    settleSquads(s, data);
    const q = s.squads![0];
    expect(q.chief).toBe(ids[3]);
    const last = (s.npcs[ids[3]].name ?? '').split(' ').pop();
    expect(squadName(s, data, q, 'en')).toBe(`${last}'s boys`);
    expect(squadName(s, data, q, 'es')).toBe(`Los muchachos de ${last}`);
    expect(reduce(s, ctx, { type: 'setSquadChief', squadId: q.id, npcId: ids[1] })).toBe(true);
    settleSquads(s, data);
    expect(s.squads![0].chief).toBe(ids[1]);
    expect(setSquadChief(s, q.id, 'nobody')).toBe(false);
    // The picked chief leaves: the best man leads again.
    fireCrew(s, ctx, ids[1]);
    expect(s.squads![0].chief).toBe(ids[3]);
  });

  it('the rank caps the squads: Associate 1, Made 2, Capo 4', () => {
    const { s, ctx } = fresh(7);
    expect(maxSquads(s, data)).toBe(1);
    hireMany(s, ctx, 12);
    expect(s.squads).toHaveLength(1);
    s.player.rankIndex = 1;
    expect(maxSquads(s, data)).toBe(2);
    settleSquads(s, data);
    expect(s.squads).toHaveLength(2);
    s.player.rankIndex = 2;
    expect(maxSquads(s, data)).toBe(4);
    hireMany(s, ctx, 10);
    expect(s.squads).toHaveLength(4);
    expect(s.squads!.every((q) => q.members.length === 5)).toBe(true);
  });

  it('the attack odds use squad strength', () => {
    const { s, ctx } = fresh(8);
    s.flags.city_unlocked = true;
    const target = Object.keys(s.blocks).find(
      (id) =>
        s.blocks[id].owner !== 'player' &&
        data.block.get(id)?.neighbors.some((n) => s.blocks[n]?.owner === 'player'),
    )!;
    s.blocks[target].defenders = 12;
    const ids = hireMany(s, ctx, 4);
    ids.forEach((id) => (s.npcs[id].grade = 'regular'));
    const plain = attackOdds(s, data, target, 10).pWin;
    expect(forceMult(s, data)).toBeCloseTo(1, 9);
    s.npcs[ids[0]].grade = 'heavy';
    const graded = attackOdds(s, data, target, 10).pWin;
    expect(graded).toBeGreaterThan(plain);
    const more = hireMany(s, ctx, 1);
    s.npcs[more[0]].grade = 'regular';
    expect(squadActive(s, data, s.squads![0])).toBe(true);
    expect(attackOdds(s, data, target, 10).pWin).toBeGreaterThan(graded);
    expect(squadStrength(s, data, s.squads![0])).toBeCloseTo((4 * 3 + 6) * 1.25, 9);
  });

  it('a guarding squad adds 10% defense to its block, and only a full one', () => {
    const { s, ctx } = fresh(9);
    hireMany(s, ctx, 5);
    const mine = Object.keys(s.blocks).find((id) => s.blocks[id].owner === 'player')!;
    const q = s.squads![0];
    expect(postSquad(s, q.id, mine)).toBe(true);
    expect(guardMult(s, data, mine)).toBeCloseTo(1 + M.squad.guardDefenseBonus, 9);
    const rival = Object.keys(s.blocks).find(
      (id) => s.blocks[id].owner !== 'player' && s.blocks[id].owner !== 'neutral',
    );
    if (rival) expect(postSquad(s, q.id, rival)).toBe(false);
    fireCrew(s, ctx, q.members[0]);
    expect(guardMult(s, data, mine)).toBe(1);
  });

  it('letting a Muscle go takes their men from the free pool', () => {
    const { s, ctx } = fresh(10);
    const [id] = hireMany(s, ctx, 1);
    const before = s.soldiers;
    fireCrew(s, ctx, id);
    expect(s.soldiers).toBe(Math.max(0, before - 3));
  });

  it('men lost in a fight can put Muscle out of the crew and break a squad', () => {
    const { s, ctx } = fresh(11);
    hireMany(s, ctx, 5);
    const out = hurtInFight(s, ctx, 200, 'Dock Street');
    expect(out.length).toBeGreaterThan(0);
    for (const id of out) {
      expect(s.crew).not.toContain(id);
      expect(squadOf(s, id)).toBeUndefined();
    }
    expect(s.squads?.[0] ? squadActive(s, data, s.squads[0]) : false).toBe(false);
  });

  it('a capo promotion leaves the squad; nothing changes while away', () => {
    const { s, ctx } = fresh(12);
    const ids = hireMany(s, ctx, 5);
    s.player.rankIndex = 1;
    const district = data.city.districts[0].id;
    expect(promoteCapo(s, ctx, ids[0], district)).toBe(true);
    expect(squadOf(s, ids[0])).toBeUndefined();
    const before = JSON.stringify({ crew: s.crew, squads: s.squads, soldiers: s.soldiers });
    // A day passed hidden (offline catch-up): no fight, so no one is hurt and the squads stay as they were.
    const target = s.clock.day + 2;
    while (s.clock.day < target) step(s, ctx, 100, true);
    expect(JSON.stringify({ crew: s.crew, squads: s.squads, soldiers: s.soldiers })).toBe(before);
    expect(rivalHitOdds(s, data, 'ferro', 'nope')).toBeNull();
  });
});
