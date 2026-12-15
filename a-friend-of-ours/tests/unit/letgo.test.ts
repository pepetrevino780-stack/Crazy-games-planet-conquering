// Letting someone go (0.4.0 §8): the preview is the roll, the options move it, and nothing lands while away.
import { describe, expect, it } from 'vitest';
import { generateCrewNpc, joinCrew } from '../../src/sim/crew';
import {
  letGo,
  letGoCost,
  letGoPreview,
  memberWage,
  noteVisitSeen,
  noteWarSeen,
  racketsKnown,
  ratPressureMult,
} from '../../src/sim/letgo';
import { pressure, raidTarget } from '../../src/sim/meters';
import { step } from '../../src/sim/tick';
import { reduce } from '../../src/sim/reducer';
import * as F from '../../src/sim/formulas';
import type { GameState } from '../../src/sim/state';
import type { SimContext } from '../../src/sim/context';
import { data, fresh } from './setup';

const R = data.crew.letGo;

/** A Muscle hire with fixed traits and loyalty, a few rackets and some days on the crew. */
function setup(
  seed = 1,
  traits = ['Loudmouth'],
  loyalty = 30,
): { s: GameState; ctx: SimContext; id: string } {
  const { s, ctx } = fresh(seed);
  s.cash = 1e6;
  s.businesses.protection.owned = 10;
  s.businesses.numbers.owned = 6;
  s.businesses.bar.owned = 3;
  const npc = generateCrewNpc(s, data, 'muscle');
  joinCrew(s, ctx, npc, 'muscle');
  npc.traits = traits;
  npc.loyalty = loyalty;
  npc.hiredDay = s.clock.day;
  s.clock.day += 6;
  s.meters.fear = 40;
  return { s, ctx, id: npc.id };
}

/** Steps whole in-game days, hidden (offline catch-up) or in active play. */
function days(s: GameState, ctx: SimContext, n: number, hidden: boolean): void {
  const target = s.clock.day + n;
  while (s.clock.day < target) step(s, ctx, 100, hidden);
}

describe('let go: the risk preview', () => {
  it('lists loyalty first, then what moves the chance most, and the band matches the numbers', () => {
    const { s, id } = setup();
    const pv = letGoPreview(s, data, id, 'plain');
    expect(pv).not.toBeNull();
    if (!pv) return;
    expect(pv.factors[0].key).toBe('loyalty');
    expect(pv.factors.map((f) => f.key)).toContain('trait');
    expect(pv.factors.map((f) => f.key)).toContain('rackets');
    const rest = pv.factors.slice(1).map((f) => Math.abs(f.delta));
    expect(rest).toEqual([...rest].sort((a, b) => b - a));
    const band = pv.talk >= R.bands.high ? 'high' : pv.talk >= R.bands.medium ? 'medium' : 'low';
    expect(pv.band).toBe(band);
  });

  it('risk rises with low loyalty, time on the crew, what they saw, unpaid days and heat', () => {
    const talk = (f: (s: GameState, id: string) => void) => {
      const { s, id } = setup(3, ['Smart'], 50);
      s.meters.fear = 0;
      f(s, id);
      return letGoPreview(s, data, id, 'plain')?.talk ?? 0;
    };
    const base = talk(() => undefined);
    expect(talk((s, id) => (s.npcs[id].loyalty = 10))).toBeGreaterThan(base);
    expect(talk((s) => (s.clock.day += 10))).toBeGreaterThan(base);
    expect(talk((s, id) => (s.npcs[id].seen = { wars: 3, visits: 4 }))).toBeGreaterThan(base);
    expect(talk((s, id) => (s.npcs[id].unpaidDays = 3))).toBeGreaterThan(base);
    expect(talk((s) => (s.suspicion.cops = 60))).toBeGreaterThan(base);
    expect(talk((s, id) => s.npcs[id].tags.push({ tag: R.sawSomethingTag }))).toBeGreaterThan(base);
    expect(talk((s, id) => (s.npcs[id].traits = ['Loudmouth']))).toBeGreaterThan(base);
    expect(talk((s, id) => (s.npcs[id].traits = ['Loyal']))).toBeLessThan(base);
  });

  it('Fear lowers the risk, but above the high-Fear line it raises it, like the daily rat odds', () => {
    const at = (fear: number) => {
      const { s, id } = setup(4);
      s.meters.fear = fear;
      return letGoPreview(s, data, id, 'plain')?.talk ?? 0;
    };
    expect(at(60)).toBeLessThan(at(0));
    const high = data.agencies.meters.fear.highCrisis;
    expect(at(high + 5)).toBeGreaterThan(at(high));
    expect(F.letGoTalkChance(0.3, 95, R, high, 1.5)).toBeCloseTo(0.45, 5);
  });

  it('the envelope and the job out of town cut the risk; a job out of town leaves no grudge', () => {
    const { s, id } = setup();
    const plain = letGoPreview(s, data, id, 'plain');
    const env = letGoPreview(s, data, id, 'envelope');
    const away = letGoPreview(s, data, id, 'away');
    expect(env?.talk).toBeLessThan(plain?.talk ?? 0);
    expect(env?.grudge).toBeLessThan(plain?.grudge ?? 0);
    expect(away?.grudge).toBe(0);
    expect(env?.cost).toBe(Math.ceil(memberWage(s, data, id) * R.options.envelope.wageDays));
    expect(plain?.cost).toBe(0);
  });

  it('"Have a word" helps when you are feared and backfires when you are not', () => {
    const { s, id } = setup();
    s.meters.fear = (R.options.word.fearAtLeast ?? 50) + 10;
    expect(letGoPreview(s, data, id, 'word')?.backfire).toBe(false);
    expect(letGoPreview(s, data, id, 'word')?.talk).toBeLessThan(
      letGoPreview(s, data, id, 'plain')?.talk ?? 0,
    );
    s.meters.fear = 10;
    const word = letGoPreview(s, data, id, 'word');
    expect(word?.backfire).toBe(true);
    expect(word?.talk).toBeGreaterThan(letGoPreview(s, data, id, 'plain')?.talk ?? 0);
  });

  it('an Earner knows their own racket first; knowledge grows with days on the crew', () => {
    const { s, ctx, id } = setup();
    const earner = generateCrewNpc(s, data, 'earner');
    joinCrew(s, ctx, earner, 'earner');
    earner.assignment = 'bar';
    expect(racketsKnown(s, data, earner)[0]).toBe('bar');
    expect(racketsKnown(s, data, earner)).toHaveLength(1);
    s.clock.day += R.knowsRacketEveryDays * 2;
    expect(racketsKnown(s, data, earner)).toHaveLength(3);
    expect(racketsKnown(s, data, s.npcs[id]).length).toBeGreaterThan(1);
  });
});

describe('let go: the roll', () => {
  it('rolled odds match the preview over many seeds (plain and envelope)', () => {
    for (const option of ['plain', 'envelope'] as const) {
      const { s, id } = setup(7);
      const pv = letGoPreview(s, data, id, option);
      if (!pv) throw new Error('no preview');
      const n = 3000;
      const count = { talk: 0, grudge: 0, quiet: 0 };
      for (let seed = 1; seed <= n; seed++) {
        const c = structuredClone(s);
        c.rngState = seed * 2654435761;
        const ctx = { ...fresh(1).ctx, events: [] };
        expect(letGo(c, ctx, id, option)).toBe(true);
        count[c.exCrew?.[0]?.outcome ?? 'quiet'] += 1;
      }
      expect(count.talk / n).toBeCloseTo(pv.talk, 1);
      expect(count.grudge / n).toBeCloseTo(pv.grudge, 1);
      expect(Math.abs(count.talk / n - pv.talk)).toBeLessThan(0.03);
      expect(Math.abs(count.grudge / n - pv.grudge)).toBeLessThan(0.03);
    }
  });

  it('the same seed gives the same outcome, day and rival', () => {
    const a = setup(11);
    const b = setup(11);
    letGo(a.s, a.ctx, a.id, 'plain');
    letGo(b.s, b.ctx, b.id, 'plain');
    expect(a.s.exCrew).toEqual(b.s.exCrew);
    expect(a.s.exCrew?.[0].dueDay).toBeGreaterThanOrEqual(a.s.clock.day + R.consequenceDays[0]);
    expect(a.s.exCrew?.[0].dueDay).toBeLessThanOrEqual(a.s.clock.day + R.consequenceDays[1]);
  });

  it('pays the option, takes them off the crew, and refuses without the money', () => {
    const { s, ctx, id } = setup();
    s.cash = 0;
    expect(reduce(s, ctx, { type: 'letGo', npcId: id, option: 'envelope' })).toBe(false);
    expect(s.crew).toContain(id);
    s.cash = 1e6;
    const cost = letGoCost(s, data, id, 'envelope');
    expect(reduce(s, ctx, { type: 'letGo', npcId: id, option: 'envelope' })).toBe(true);
    expect(s.cash).toBe(1e6 - cost);
    expect(s.crew).not.toContain(id);
    expect(s.exCrew).toHaveLength(1);
  });
});

/** A seed where letting this member go ends in `outcome`. */
function rolled(outcome: 'talk' | 'grudge'): { s: GameState; ctx: SimContext; id: string } {
  for (let seed = 1; seed < 500; seed++) {
    const r = setup(seed, ['Loudmouth', 'Greedy'], 10);
    letGo(r.s, r.ctx, r.id, 'plain');
    if (r.s.exCrew?.[0].outcome === outcome) return r;
  }
  throw new Error(`no ${outcome} seed`);
}

describe('let go: consequences land in active play only', () => {
  it('a talker changes nothing while hidden, then brings heat, a headline and raid pressure', () => {
    const { s, ctx } = rolled('talk');
    const rec = s.exCrew?.[0];
    if (!rec) throw new Error('no record');
    const news = () => s.news.filter((n) => n.text.en.includes('police headquarters')).length;
    days(s, ctx, 5, true);
    expect(rec.done).toBe(false);
    expect(news()).toBe(0);
    expect(s.ratTips ?? []).toHaveLength(0);
    const cops = s.suspicion.cops;
    days(s, ctx, 1, false);
    expect(rec.done).toBe(true);
    expect(news()).toBe(1);
    expect(s.suspicion.cops).toBeGreaterThan(cops);
    expect(s.ratTips?.length).toBeGreaterThan(0);
    expect(rec.returnDay).toBeGreaterThan(s.clock.day);
    const told = rec.rackets[0];
    expect(ratPressureMult(s, data, told)).toBe(R.talk.pressureMult);
    const withTip = pressure(s, data, 'cops');
    const saved = s.ratTips;
    s.ratTips = [];
    expect(withTip).toBeGreaterThan(pressure(s, data, 'cops'));
    s.ratTips = saved;
    expect(raidTarget(s, data, 'cops')).toBeTruthy();
    days(s, ctx, R.talk.pressureDays + 1, false);
    expect(ratPressureMult(s, data, told)).toBe(1);
  });

  it('a grudge sends them to a rival family with a few men, in active play only', () => {
    const { s, ctx, id } = rolled('grudge');
    const rec = s.exCrew?.[0];
    if (!rec?.rival) throw new Error('no rival');
    const total = () =>
      Object.values(s.blocks)
        .filter((b) => b.owner === rec.rival)
        .reduce((a, b) => a + b.defenders, 0);
    days(s, ctx, 4, true);
    expect(rec.done).toBe(false);
    expect(s.npcs[id].status).toBe('gone');
    const before = total();
    // The next active day: the family may also regrow defenders; the grudge adds its men on top.
    s.clock.dayMs = data.economy.dayLengthMs - 100;
    step(s, ctx, 100, false);
    expect(rec.done).toBe(true);
    expect(s.npcs[id].status).toBe('defected');
    expect(total()).toBeGreaterThanOrEqual(before + R.grudge.rivalDefenders);
  });
});

describe('let go: what they saw', () => {
  it('wars count for muscle; crew visits count for everyone, a member visit for that member', () => {
    const { s, ctx, id } = setup();
    const e = generateCrewNpc(s, data, 'earner');
    joinCrew(s, ctx, e, 'earner');
    noteWarSeen(s);
    expect(s.npcs[id].seen?.wars).toBe(1);
    expect(e.seen?.wars ?? 0).toBe(0);
    noteVisitSeen(s, 'generic:crew_member');
    expect(s.npcs[id].seen?.visits).toBe(1);
    expect(e.seen?.visits).toBe(1);
    noteVisitSeen(s, e.id);
    expect(e.seen?.visits).toBe(2);
    expect(s.npcs[id].seen?.visits).toBe(1);
  });
});
