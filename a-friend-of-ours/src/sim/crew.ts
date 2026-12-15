import type { GameData } from '../content/types';
import type { SimContext } from './context';
import type { GameState, NpcState } from './state';
import * as F from './formulas';
import {
  activeCrew,
  addRespect,
  addSuspicion,
  addTag,
  bossRivalId,
  effectiveRank,
  npcName,
  pushNews,
  spend,
} from './helpers';
import { pick, pickN, rand } from './rng';
import { hirePrice, topDollarPrice } from './prices';
import { rollGrade, settleSquads } from './squads';
import { bestEarnerTarget } from './earners';

export function traitLoyaltyBase(data: GameData, traits: string[]): number {
  return traits.reduce((a, t) => a + (data.trait.get(t)?.loyaltyBase ?? 0), 0);
}

export function generateCrewNpc(s: GameState, data: GameData, roleId: string): NpcState {
  s.counters.npc += 1;
  const id = `crew_${s.counters.npc}`;
  const P = data.crew.namePools;
  let name = `${pick(s, P.first)} ${pick(s, P.last)}`;
  if (rand(s) < 0.25) {
    const [first, last] = name.split(' ');
    name = `${first} "${pick(s, P.nicknames)}" ${last}`;
  }
  const traits = pickN(
    s,
    data.crew.traits.filter((t) => !t.heavyOnly).map((t) => t.id),
    2,
  );
  const base = data.crew.loyalty.baseLoyaltyGenerated + traitLoyaltyBase(data, traits);
  const npc: NpcState = {
    id,
    status: 'active',
    loyalty: base,
    fear: 0,
    tags: [],
    role: roleId,
    traits,
    hiredDay: s.clock.day,
    unpaidDays: 0,
    baseLoyalty: base,
    name,
    portrait: 'crew_generic',
    generated: true,
  };
  s.npcs[id] = npc;
  return npc;
}

export function roleUnlocked(s: GameState, data: GameData, roleId: string): boolean {
  const role = data.role.get(roleId);
  return !!role && effectiveRank(s) >= role.unlock.rank;
}

export function joinCrew(s: GameState, ctx: SimContext, npc: NpcState, roleId: string): void {
  npc.role = roleId;
  npc.status = 'active';
  npc.hiredDay = s.clock.day;
  if (!s.crew.includes(npc.id)) s.crew.push(npc.id);
  const role = ctx.data.role.get(roleId);
  const soldiers = Number(role?.effect.soldiers ?? 0);
  if (soldiers) {
    s.soldiers += soldiers;
    npc.brought = soldiers;
  }
  // "Best money": the racket where he adds the most, measured by the same picker the Crew page shows.
  if (roleId === 'earner') npc.assignment = bestEarnerTarget(s, ctx.data, npc.id) ?? 'protection';
  if (roleId === 'muscle') settleSquads(s, ctx.data);
  ctx.events.push({ type: 'crew', kind: 'hired', npcId: npc.id });
}

/** A hire: cash only. Muscle roll a grade (§11); "top dollar" pays more for better odds, never ads or real money. */
export function hireCrew(s: GameState, ctx: SimContext, roleId: string, topDollar = false): string | null {
  const role = ctx.data.role.get(roleId);
  if (!role || role.promoteFrom || !roleUnlocked(s, ctx.data, roleId)) return null;
  if (topDollar && roleId !== 'muscle') return null;
  if (!spend(s, topDollar ? topDollarPrice(s, ctx.data) : hirePrice(s, ctx.data, roleId))) return null;
  const npc = generateCrewNpc(s, ctx.data, roleId);
  if (roleId === 'muscle') rollGrade(s, ctx.data, npc, topDollar);
  joinCrew(s, ctx, npc, roleId);
  return npc.id;
}

export function fireCrew(s: GameState, ctx: SimContext, npcId: string): boolean {
  if (!s.crew.includes(npcId)) return false;
  s.crew = s.crew.filter((id) => id !== npcId);
  const npc = s.npcs[npcId];
  // A Muscle's men walk out with them (from the free pool; men holding blocks stay at their posts).
  if (npc?.role === 'muscle') s.soldiers = Math.max(0, s.soldiers - (npc.brought ?? 0));
  if (npc) {
    npc.status = npc.generated ? 'gone' : 'active';
    npc.role = undefined;
    npc.districtId = undefined;
    addTag(npc, 'fired_me');
  }
  settleSquads(s, ctx.data);
  ctx.events.push({ type: 'crew', kind: 'fired', npcId });
  return true;
}

export function capoSlots(s: GameState, data: GameData): number {
  const capo = data.role.get('capo');
  return capo?.slotsByRank?.[String(effectiveRank(s))] ?? 0;
}

export function promoteCapo(s: GameState, ctx: SimContext, npcId: string, districtId: string): boolean {
  const npc = s.npcs[npcId];
  const capo = ctx.data.role.get('capo');
  if (!npc || !capo || npc.status !== 'active' || !s.crew.includes(npcId)) return false;
  if (!capo.promoteFrom?.includes(npc.role ?? '')) return false;
  const used = activeCrew(s).filter((n) => n.role === 'capo').length;
  if (used >= capoSlots(s, ctx.data) || !ctx.data.district.has(districtId)) return false;
  npc.role = 'capo';
  npc.districtId = districtId;
  npc.assignment = undefined;
  settleSquads(s, ctx.data);
  ctx.events.push({ type: 'crew', kind: 'promoted', npcId });
  return true;
}

export function assignCrew(s: GameState, data: GameData, npcId: string, target: string): boolean {
  const npc = s.npcs[npcId];
  if (!npc || !s.crew.includes(npcId)) return false;
  if (npc.role === 'earner' && data.business.has(target)) npc.assignment = target;
  else if (npc.role === 'capo' && data.district.has(target)) npc.districtId = target;
  else return false;
  return true;
}

export function jailCrewMember(s: GameState, ctx: SimContext, npcId: string, days: number): void {
  const npc = s.npcs[npcId];
  if (!npc) return;
  const lawyer = activeCrew(s).some((n) => n.role === 'lawyer');
  const d = lawyer ? Number(ctx.data.role.get('lawyer')?.effect.jailDays ?? 1) : days;
  npc.status = 'jailed';
  npc.jailedUntilDay = s.clock.day + d;
  ctx.events.push({ type: 'crew', kind: 'jailed', npcId });
}

export function releaseJailed(s: GameState, ctx: SimContext, npcId: string): boolean {
  const npc = s.npcs[npcId];
  if (!npc || npc.status !== 'jailed') return false;
  npc.status = 'active';
  npc.jailedUntilDay = undefined;
  ctx.events.push({ type: 'crew', kind: 'released', npcId });
  return true;
}

/** Daily wage run (§9). Returns whether everyone was paid. */
export function payWages(s: GameState, ctx: SimContext, total: number): boolean {
  if (total <= 0) return true;
  if (spend(s, total)) {
    s.week.spentWages += total;
    return true;
  }
  ctx.events.push({ type: 'toast', key: 'toast.wages_unpaid' });
  return false;
}

export function dailyCrew(s: GameState, ctx: SimContext, paid: boolean, hidden = false): void {
  const data = ctx.data;
  const L = data.crew.loyalty;
  const anx = data.agencies.meters.anxiety;
  const sunnyDef = data.rival.get('sunny');
  const sunnyDebt = s.rivals.sunny?.stats.debt ?? 0;
  const sunnyIsBoss = bossRivalId(s, data) === 'sunny';
  const day = s.clock.day;
  for (const npc of Object.values(s.npcs)) {
    npc.tags = npc.tags.filter((t) => t.untilDay === undefined || t.untilDay > day);
    if (npc.status === 'jailed' && npc.jailedUntilDay !== undefined && npc.jailedUntilDay <= day)
      releaseJailed(s, ctx, npc.id);
  }
  for (const npc of activeCrew(s)) {
    let l = F.loyaltyDrift(npc.loyalty, npc.baseLoyalty, L.driftPerDay);
    if (paid) {
      l += L.paidBonusPerDay;
      npc.unpaidDays = 0;
    } else {
      const mult = npc.traits.reduce((m, t) => m * (data.trait.get(t)?.unpaidPenaltyMult ?? 1), 1);
      l += L.unpaidPenaltyPerDay * mult;
      npc.unpaidDays += 1;
    }
    if (s.meters.anxiety >= anx.thresholds.penalty) l += anx.penaltyLoyaltyPerDay;
    if (sunnyDef && !sunnyIsBoss && sunnyDebt > (sunnyDef.loyaltyDrainAboveDebt ?? 30))
      l -= sunnyDef.loyaltyDrainPerDay ?? 0.5;
    npc.loyalty = Math.max(0, Math.min(100, l));
  }
  // Betrayals roll after loyalty moves; greed makes everyone hungrier (§6.3). Never while hidden.
  if (hidden) return;
  const betray =
    F.betrayalMult(s.meters.greed) *
    (s.meters.fear > data.agencies.meters.fear.highCrisis ? L.highFearRatMult : 1);
  for (const npc of activeCrew(s)) {
    if (npc.loyalty < L.snitchBelow && rand(s) < L.snitchChancePerDay * betray) {
      addSuspicion(s, 'da', L.snitchDaSpike);
      addTag(npc, 'snitched', day + 14);
      ctx.events.push({ type: 'crew', kind: 'snitch', npcId: npc.id });
    }
    const defectMult = npc.traits.reduce((m, t) => m * (data.trait.get(t)?.defectMult ?? 1), 1);
    if (npc.loyalty < L.defectBelow && rand(s) < L.defectChancePerDay * betray * defectMult) {
      npc.status = 'defected';
      s.crew = s.crew.filter((id) => id !== npc.id);
      addRespect(s, data, -5);
      const name = npcName(s, data, npc.id);
      pushNews(s, ctx, {
        en: `${name.toUpperCase()} SEEN WITH RIVAL CREW`,
        es: `VEN A ${name.toUpperCase()} CON GENTE RIVAL`,
      });
      ctx.events.push({ type: 'crew', kind: 'defect', npcId: npc.id });
    }
  }
}

/** Old-school crew hate the forbidden racket (crew.json trait Old-School). */
export function forbiddenRacketLoyaltyHit(s: GameState, data: GameData): void {
  for (const npc of activeCrew(s)) {
    for (const t of npc.traits) {
      const hit = data.trait.get(t)?.forbiddenRacketLoyaltyHit;
      if (hit) npc.loyalty = Math.max(0, npc.loyalty + hit);
    }
  }
}
